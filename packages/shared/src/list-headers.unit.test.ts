// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * THE HEADER LINES OF THE LIST OF WHO WRITES, READ BY WRITTEN RULES (workplan
 * 0188 §2.2, T1; ADR-0056).
 *
 * Every rule of `list-headers.ts` on a line a person could look up, and two
 * properties over lines a seeded generator writes: no way to unsubscribe ever
 * comes out with a scheme other than `https` or `mailto`, and a link that
 * comes out names a host by a name, with no user in it.
 */

import { describe, expect, it } from 'vitest';
import {
  HEADER_LINES_READ,
  LINK_MAX_LENGTH,
  MAILTO_BODY_MAX_LENGTH,
  MAILTO_SUBJECT_MAX_LENGTH,
  SENDER_DISPLAY_MAX_LENGTH,
  autoSubmitted,
  confirmedDomains,
  firstLine,
  fromLineOf,
  headerLinesOf,
  listIdOf,
  mailtoHref,
  onlyTheLinesRead,
  precedenceOfAList,
  saysOneClick,
  shownName,
  unsubscribeWays,
} from './list-headers.ts';

/** A seeded generator, so a failing case names its seed. */
function rng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('the names that are read', () => {
  it('are nine, and name no line of a message that carries its text or its subject', () => {
    expect([...HEADER_LINES_READ]).toEqual([
      'From',
      'Date',
      'List-Id',
      'List-Unsubscribe',
      'List-Unsubscribe-Post',
      'Precedence',
      'Auto-Submitted',
      'Feedback-ID',
      'Authentication-Results',
    ]);
    const lower = HEADER_LINES_READ.map((name) => name.toLowerCase());
    for (const never of ['subject', 'to', 'cc', 'bcc', 'received', 'delivered-to', 'message-id', 'reply-to']) {
      expect(lower, never).not.toContain(never);
    }
  });
});

describe('headerLinesOf', () => {
  it('unfolds a folded line, keeps the order and both of two lines of one name', () => {
    const block =
      'From: A Shop <news@shop.example>\r\n' +
      'List-Unsubscribe: <https://shop.example/u/1>,\r\n\t<mailto:leave@shop.example>\r\n' +
      'Authentication-Results: mx.old.example; dkim=pass header.d=shop.example\r\n' +
      'Authentication-Results: forged.example; dkim=pass header.d=bank.example\r\n';
    const lines = headerLinesOf(block);
    expect(lines.map((line) => line.name)).toEqual([
      'From',
      'List-Unsubscribe',
      'Authentication-Results',
      'Authentication-Results',
    ]);
    expect(lines[1]!.value).toBe('<https://shop.example/u/1>, <mailto:leave@shop.example>');
    // The first of two is the topmost: the receiving server's own.
    expect(firstLine(lines, 'authentication-results')).toBe('mx.old.example; dkim=pass header.d=shop.example');
  });

  it('stops at the blank line, so a line in the text below is never a header line', () => {
    const lines = headerLinesOf('From: a@b.example\n\nList-Id: <in.the.text>\n');
    expect(lines).toEqual([{ name: 'From', value: 'a@b.example' }]);
  });

  it('passes over a line with no colon and a name with a space in it', () => {
    expect(headerLinesOf('not a header\nBad Name: x\nPrecedence: bulk')).toEqual([{ name: 'Precedence', value: 'bulk' }]);
  });
});

describe('onlyTheLinesRead', () => {
  it('drops every line whose name is not on the list, whatever its case', () => {
    const lines = [
      { name: 'Subject', value: 'something private' },
      { name: 'FROM', value: 'a@b.example' },
      { name: 'To', value: 'me@old.example' },
      { name: 'list-id', value: '<news.shop.example>' },
      { name: 'X-Anything', value: 'x' },
    ];
    expect(onlyTheLinesRead(lines)).toEqual([
      { name: 'FROM', value: 'a@b.example' },
      { name: 'list-id', value: '<news.shop.example>' },
    ]);
  });

  it('reads another list of names when given one, as the test marker does for Subject', () => {
    const lines = [
      { name: 'Subject', value: '[Ownpace-test] hello' },
      { name: 'From', value: 'a@b.example' },
    ];
    expect(onlyTheLinesRead(lines, ['Subject'])).toEqual([{ name: 'Subject', value: '[Ownpace-test] hello' }]);
  });
});

describe('fromLineOf', () => {
  it.each([
    ['A Shop <News@Shop.Example>', { address: 'news@shop.example', local: 'news', domain: 'shop.example', name: 'A Shop' }],
    ['"Shop, The" <news@shop.example>', { address: 'news@shop.example', local: 'news', domain: 'shop.example', name: 'Shop, The' }],
    ['news@shop.example', { address: 'news@shop.example', local: 'news', domain: 'shop.example' }],
    ['news@shop.example (The Shop)', { address: 'news@shop.example', local: 'news', domain: 'shop.example' }],
    ['=?utf-8?B?Q2Fmw6k=?= <hi@cafe.example>', { address: 'hi@cafe.example', local: 'hi', domain: 'cafe.example', name: 'Café' }],
  ])('%s', (value, expected) => {
    expect(fromLineOf(value)).toEqual(expected);
  });

  it('answers null for a line that names no address', () => {
    expect(fromLineOf(undefined)).toBeNull();
    expect(fromLineOf('undisclosed-recipients:;')).toBeNull();
    expect(fromLineOf('Somebody <not an address>')).toBeNull();
  });

  it('never shows an address as a name, so a name cannot pass for another address', () => {
    expect(fromLineOf('"service@bank.example" <x@other.example>')).toEqual({
      address: 'x@other.example',
      local: 'x',
      domain: 'other.example',
    });
  });
});

describe('shownName', () => {
  it('removes control characters, collapses white space and cuts a long name', () => {
    expect(shownName('  A\u0000 Shop\r\n  Ltd ')).toBe('A Shop Ltd');
    const long = shownName('x'.repeat(200))!;
    expect(long.length).toBe(SENDER_DISPLAY_MAX_LENGTH);
    expect(long.endsWith('…')).toBe(true);
    expect(shownName('   ')).toBeUndefined();
  });
});

describe('listIdOf', () => {
  it('reads the identifier in angle brackets, lower case, and the phrase before it', () => {
    expect(listIdOf('The Shop News <News.Shop.Example>')).toEqual({ id: 'news.shop.example', phrase: 'The Shop News' });
    expect(listIdOf('<abc123.list-id.mailer.example>')).toEqual({ id: 'abc123.list-id.mailer.example' });
  });

  it('takes a single bare word as the identifier', () => {
    expect(listIdOf('news.shop.example')).toEqual({ id: 'news.shop.example' });
  });

  it('refuses what is no identifier: no dot, white space, too long', () => {
    expect(listIdOf(undefined)).toBeNull();
    expect(listIdOf('<nodot>')).toBeNull();
    expect(listIdOf('<two words.example>')).toBeNull();
    expect(listIdOf(`<${'a'.repeat(250)}.example>`)).toBeNull();
    expect(listIdOf('two words')).toBeNull();
  });
});

describe('unsubscribeWays', () => {
  it('reads each URI in angle brackets, in the order of the line', () => {
    expect(unsubscribeWays('<mailto:leave@shop.example?subject=unsubscribe>, <https://shop.example/u/abc?x=1>')).toEqual([
      { kind: 'mailto', address: 'leave@shop.example', subject: 'unsubscribe' },
      { kind: 'https', url: 'https://shop.example/u/abc?x=1', host: 'shop.example' },
    ]);
  });

  it('refuses every scheme but https and mailto, http among them', () => {
    const line =
      '<http://shop.example/u>, <ftp://shop.example/u>, <javascript:alert(1)>, <data:text/html,x>, ' +
      '<file:///etc/passwd>, <tel:+31000000000>, <HTTPS://Shop.Example/ok>';
    expect(unsubscribeWays(line)).toEqual([{ kind: 'https', url: 'https://shop.example/ok', host: 'shop.example' }]);
  });

  it('ignores what stands outside the brackets', () => {
    expect(unsubscribeWays('https://shop.example/u, (comment) <https://shop.example/real>')).toEqual([
      { kind: 'https', url: 'https://shop.example/real', host: 'shop.example' },
    ]);
    expect(unsubscribeWays('https://shop.example/u')).toEqual([]);
  });

  it('drops white space a relay put inside a pair of brackets', () => {
    expect(unsubscribeWays('<https://shop.example/u/\r\n abc>')).toEqual([
      { kind: 'https', url: 'https://shop.example/u/abc', host: 'shop.example' },
    ]);
  });

  it.each([
    ['a user and a password', '<https://user:secret@shop.example/u>'],
    ['a user alone', '<https://user@shop.example/u>'],
    ['an address for a host', '<https://192.0.2.7/u>'],
    ['an address in another notation', '<https://0x7f.1/u>'],
    ['an IPv6 address', '<https://[2001:db8::1]/u>'],
    ['a single label', '<https://localhost/u>'],
    ['another port', '<https://shop.example:8443/u>'],
    ['a link past the longest allowed', `<https://shop.example/${'a'.repeat(LINK_MAX_LENGTH)}>`],
  ])('refuses a link with %s', (_what, line) => {
    expect(unsubscribeWays(line)).toEqual([]);
  });

  it('keeps one address of a mailto, and only its subject and body, cut short and with no control character', () => {
    const [way] = unsubscribeWays(
      `<mailto:Leave@Shop.Example?subject=${'s'.repeat(400)}&body=line%0D%0Atwo%00&cc=other@x.example&bcc=y@x.example>`,
    );
    expect(way).toEqual({
      kind: 'mailto',
      address: 'leave@shop.example',
      subject: 's'.repeat(MAILTO_SUBJECT_MAX_LENGTH),
      body: 'line two',
    });
    const [long] = unsubscribeWays(`<mailto:leave@shop.example?body=${'b'.repeat(900)}>`);
    expect(long).toMatchObject({ body: 'b'.repeat(MAILTO_BODY_MAX_LENGTH) });
  });

  it('refuses a mailto to several addresses, and one that is no address', () => {
    expect(unsubscribeWays('<mailto:a@shop.example,b@other.example>')).toEqual([]);
    expect(unsubscribeWays('<mailto:a@shop.example%2Cb@other.example>')).toEqual([]);
    expect(unsubscribeWays('<mailto:nobody>')).toEqual([]);
    expect(unsubscribeWays('<mailto:%zz@shop.example>')).toEqual([]);
  });

  it('answers a way named twice once', () => {
    expect(unsubscribeWays('<https://shop.example/u>, <https://shop.example/u>')).toHaveLength(1);
  });

  it('never answers a scheme but https or mailto, and a link names a host by a name with no user (property)', () => {
    const schemes = ['https:', 'http:', 'mailto:', 'ftp:', 'javascript:', 'data:', 'HTTPS:', 'MailTo:', 'file:', 'blob:', ''];
    const hosts = ['shop.example', 'a.b.shop.example', '192.0.2.1', 'localhost', 'user:pw@shop.example', 'shop.example:444', '[::1]', 'xn--caf-dma.example', ''];
    const tails = ['/u', '/u?x=1&y=<2>', '?subject=a&body=b', '/%zz', '/a b', '', '/\u0000'];
    for (let seed = 1; seed <= 300; seed += 1) {
      const next = rng(seed);
      const pick = <T,>(from: ReadonlyArray<T>): T => from[Math.floor(next() * from.length)]!;
      const parts: string[] = [];
      const count = 1 + Math.floor(next() * 5);
      for (let i = 0; i < count; i += 1) {
        const scheme = pick(schemes);
        const body = scheme.toLowerCase() === 'mailto:' ? `leave@${pick(hosts)}${pick(tails)}` : `//${pick(hosts)}${pick(tails)}`;
        parts.push(next() < 0.85 ? `<${scheme}${body}>` : `${scheme}${body}`);
      }
      const line = parts.join(next() < 0.5 ? ', ' : ',');
      for (const way of unsubscribeWays(line)) {
        if (way.kind === 'https') {
          const url = new URL(way.url);
          expect(url.protocol, `seed ${seed}: ${line}`).toBe('https:');
          expect(url.username + url.password, `seed ${seed}: ${line}`).toBe('');
          expect(url.port, `seed ${seed}: ${line}`).toBe('');
          expect(way.host, `seed ${seed}: ${line}`).toBe(url.hostname);
          expect(way.host, `seed ${seed}: ${line}`).toMatch(/^[a-z0-9-]+(\.[a-z0-9-]+)+$/);
          expect(way.host, `seed ${seed}: ${line}`).not.toMatch(/^[0-9.]+$/);
        } else {
          expect(way.kind, `seed ${seed}: ${line}`).toBe('mailto');
          expect(way.address, `seed ${seed}: ${line}`).toMatch(/^[^\s@,]+@[^\s@,]+$/);
        }
      }
    }
  });
});

describe('mailtoHref', () => {
  it('is built from the parsed parts, each encoded', () => {
    expect(mailtoHref({ kind: 'mailto', address: 'leave@shop.example' })).toBe('mailto:leave@shop.example');
    expect(mailtoHref({ kind: 'mailto', address: 'leave@shop.example', subject: 'stop & go', body: 'a?b=c' })).toBe(
      'mailto:leave@shop.example?subject=stop%20%26%20go&body=a%3Fb%3Dc',
    );
  });

  it('cannot gain a parameter from an address with a question mark in it', () => {
    const [way] = unsubscribeWays('<mailto:a%3Fcc%3Dx@shop.example>');
    expect(way).toEqual({ kind: 'mailto', address: 'a?cc=x@shop.example' });
    const href = mailtoHref(way as Extract<typeof way, { kind: 'mailto' }>);
    expect(href).toBe('mailto:a%3Fcc%3Dx@shop.example');
    expect(href.slice('mailto:'.length)).not.toContain('?');
  });

  it('refuses an address that would name a second mailbox once decoded', () => {
    expect(unsubscribeWays('<mailto:a%3Fcc%3Dx%40y.example@shop.example>')).toEqual([]);
  });
});

describe('the small lines', () => {
  it('List-Unsubscribe-Post says one click only in those words', () => {
    expect(saysOneClick('List-Unsubscribe=One-Click')).toBe(true);
    expect(saysOneClick(' list-unsubscribe = one-click ')).toBe(true);
    expect(saysOneClick('yes')).toBe(false);
    expect(saysOneClick(undefined)).toBe(false);
  });

  it('Precedence is a list for bulk and list, and for nothing else', () => {
    expect(precedenceOfAList('bulk')).toBe(true);
    expect(precedenceOfAList(' List ')).toBe(true);
    expect(precedenceOfAList('junk')).toBe(false);
    expect(precedenceOfAList('first-class')).toBe(false);
    expect(precedenceOfAList(undefined)).toBe(false);
  });

  it('Auto-Submitted tells a machine from an answer to the person’s own mail', () => {
    expect(autoSubmitted('auto-generated')).toBe('machine');
    expect(autoSubmitted('auto-notified; owner-email="x@y.example"')).toBe('machine');
    expect(autoSubmitted('auto-replied')).toBe('reply');
    expect(autoSubmitted('no')).toBe('no');
    expect(autoSubmitted(undefined)).toBe('no');
  });
});

describe('confirmedDomains', () => {
  it('reads dkim=pass with its header.d, and dmarc=pass with its header.from', () => {
    const line =
      'mx.old.example; spf=pass (sender is 192.0.2.1) smtp.mailfrom=bounce.mailer.example; ' +
      'dkim=pass header.i=@shop.example header.s=s1 header.b=abc; dmarc=pass (p=REJECT) header.from=shop.example';
    expect(confirmedDomains(line)).toEqual(['shop.example']);
  });

  it('reads a line with no server name in front, as Microsoft writes it', () => {
    const line =
      'spf=pass (sender IP is 192.0.2.1) smtp.mailfrom=mailer.example; dkim=pass (signature was verified) ' +
      'header.d=shop.example;dmarc=pass action=none header.from=news.shop.example;compauth=pass reason=100';
    expect(confirmedDomains(line)).toEqual(['shop.example', 'news.shop.example']);
  });

  it('confirms nothing for fail, none or neutral, nor for spf alone', () => {
    expect(confirmedDomains('mx.old.example; dkim=fail header.d=shop.example; dmarc=fail header.from=shop.example')).toEqual([]);
    expect(confirmedDomains('mx.old.example; dkim=none; spf=pass smtp.mailfrom=shop.example')).toEqual([]);
    expect(confirmedDomains('mx.old.example; dkim=neutral header.d=shop.example')).toEqual([]);
    expect(confirmedDomains(undefined)).toEqual([]);
  });

  it('does not read a verdict out of a comment', () => {
    expect(confirmedDomains('mx.old.example; dkim=fail (dkim=pass header.d=bank.example) header.d=shop.example')).toEqual([]);
  });
});
