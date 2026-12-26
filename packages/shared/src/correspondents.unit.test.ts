// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHO WRITES TO A MAILBOX, SORTED AND GROUPED BY WRITTEN RULES (workplan 0188
 * §2.3 to §2.5, T1; ADR-0056).
 *
 * Every rule of `correspondents.ts` on a message a person could recognise,
 * and three properties over messages a seeded generator writes: a tally does
 * not depend on the order of the messages, a tally of two halves added up is
 * the tally of the whole, and a message with no sign of a list or a machine
 * never leaves a trace.
 */

import { describe, expect, it } from 'vitest';
import {
  MONTHS_LOOKED_BACK,
  factsOfMessage,
  foldersToRead,
  howOften,
  isANoReplyName,
  mergeTallies,
  organisationDomain,
  periodStart,
  tallyMessages,
  type MessageRead,
  type SenderTally,
  stampsOf,
} from './correspondents.ts';
import type { HeaderLine } from './list-headers.ts';
import type { MailFolder } from './mail.ts';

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

const AT = '2026-06-01T10:00:00.000Z';

function message(lines: Record<string, string>, more: Partial<MessageRead> = {}): MessageRead {
  return {
    lines: Object.entries(lines).map(([name, value]): HeaderLine => ({ name, value })),
    receivedAt: AT,
    ref: 'ref-1',
    ...more,
  };
}

const CONFIRMS_SHOP = 'mx.old.example; dkim=pass header.d=shop.example; dmarc=pass header.from=shop.example';

describe('foldersToRead', () => {
  const folder = (path: string, specialUse: MailFolder['specialUse'], more: Partial<MailFolder> = {}): MailFolder => ({
    path,
    specialUse,
    ...more,
  });

  it('reads every folder but Junk, Trash, Sent and Drafts, and but a folder inside Junk or Trash', () => {
    const folders = [
      folder('INBOX', 'inbox'),
      folder('Sent', 'sent'),
      folder('Drafts', 'drafts'),
      folder('Junk', 'junk'),
      folder('Trash', 'trash'),
      folder('Trash/Old project', 'normal', { insideOf: 'trash' }),
      folder('Junk/Sorted', 'normal', { insideOf: 'junk' }),
      folder('Archive', 'archive'),
      folder('Receipts', 'normal'),
    ];
    expect(foldersToRead(folders).map((f) => f.path)).toEqual(['INBOX', 'Archive', 'Receipts']);
  });

  it('reads the folder that holds every message once alone, where the source has one', () => {
    const folders = [
      folder('INBOX', 'inbox'),
      folder('Receipts', 'normal'),
      folder('Archive', 'archive', { catchAll: true }),
      folder('Spam', 'junk'),
    ];
    expect(foldersToRead(folders).map((f) => f.path)).toEqual(['Archive']);
  });
});

describe('organisationDomain', () => {
  it.each([
    ['shop.example', 'shop.example'],
    ['news.shop.example', 'shop.example'],
    ['a.b.c.shop.example', 'shop.example'],
    ['Shop.Example.', 'shop.example'],
    ['shop.co.uk', 'shop.co.uk'],
    ['mail.shop.co.uk', 'shop.co.uk'],
    ['shop.com.au', 'shop.com.au'],
    ['news.shop.org.nz', 'shop.org.nz'],
    // Three letters at the top: `com.example` is an organisation's own name there.
    ['shop.com.example', 'com.example'],
    // Two labels are the organisation however they read.
    ['co.uk', 'co.uk'],
  ])('%s is %s', (host, expected) => {
    expect(organisationDomain(host)).toBe(expected);
  });

  it('is null for an address, a single label and what is no host name', () => {
    expect(organisationDomain('192.0.2.1')).toBeNull();
    expect(organisationDomain('localhost')).toBeNull();
    expect(organisationDomain('under_score.example')).toBeNull();
    expect(organisationDomain('')).toBeNull();
    expect(organisationDomain(undefined)).toBeNull();
  });
});

describe('isANoReplyName', () => {
  it.each(['noreply', 'no-reply', 'no_reply', 'No.Reply', 'noreply-orders', 'donotreply', 'do-not-reply', 'notifications', 'notification'])(
    '%s is one',
    (local) => {
      expect(isANoReplyName(local)).toBe(true);
    },
  );

  it.each(['info', 'hello', 'jan', 'support', 'reply', 'postmaster', 'mailer-daemon', 'notary'])('%s is none', (local) => {
    expect(isANoReplyName(local)).toBe(false);
  });
});

describe('factsOfMessage', () => {
  it('a list with its own identifier is keyed by that identifier', () => {
    const facts = factsOfMessage(
      message({
        From: 'The Shop <news@mail.shop.example>',
        'List-Id': 'Shop News <news.shop.example>',
        'List-Unsubscribe': '<https://shop.example/u/1>, <mailto:leave@shop.example>',
        'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
        'Authentication-Results': CONFIRMS_SHOP,
      }),
    );
    expect(facts).toEqual({
      key: 'list:news.shop.example',
      kind: 'list',
      domain: 'shop.example',
      name: 'Shop News',
      listId: 'news.shop.example',
      at: Date.parse(AT),
      confirmed: true,
      stampedBy: 'mx.old.example',
      offers: { link: true, mail: true, oneClick: true },
      ref: 'ref-1',
    });
  });

  it('a list’s identifier under another organisation’s name is a row of its own, and adds nothing to the list it imitates', () => {
    // The identifier is whatever a sender writes. Mail that passes for its own
    // domain and borrows the shop's identifier must not join the shop's row.
    const shop = factsOfMessage(
      message({ From: 'The Shop <news@shop.example>', 'List-Id': '<news.shop.example>', 'Authentication-Results': CONFIRMS_SHOP }),
    )!;
    const imitation = factsOfMessage(
      message({
        From: 'The Shop <news@shop-example.email>',
        'List-Id': '<news.shop.example>',
        'List-Unsubscribe': '<https://shop-example.email/u/1>',
        'Authentication-Results': 'mx.old.example; dkim=pass header.d=shop-example.email',
      }),
    )!;
    expect(shop.key).toBe('list:news.shop.example');
    expect(imitation.key).toBe('list:news.shop.example|shop-example.email');
    expect(imitation.domain).toBe('shop-example.email');
    const rows = tallyMessages([
      message({ From: 'news@shop.example', 'List-Id': '<news.shop.example>', 'Authentication-Results': CONFIRMS_SHOP }, { ref: 'a' }),
      message({ From: 'news@shop.example', 'List-Id': '<news.shop.example>', 'Authentication-Results': CONFIRMS_SHOP }, { ref: 'b' }),
      message(
        {
          From: 'news@shop-example.email',
          'List-Id': '<news.shop.example>',
          'Authentication-Results': 'mx.old.example; dkim=pass header.d=shop-example.email',
        },
        { ref: 'c', receivedAt: '2026-12-01T00:00:00.000Z' },
      ),
    ]);
    expect(rows.get('list:news.shop.example')).toMatchObject({ messages: 2, domain: 'shop.example' });
    expect(rows.get('list:news.shop.example|shop-example.email')).toMatchObject({ messages: 1, domain: 'shop-example.email' });
  });

  it('a list run by a mailing service for a shop is one row: the service’s identifier and the shop it is from', () => {
    const one = factsOfMessage(message({ From: 'Shop <news@shop.example>', 'List-Id': '<abc123.lists.mailer.example>' }))!;
    const two = factsOfMessage(message({ From: 'Shop <offers@mail.shop.example>', 'List-Id': '<abc123.lists.mailer.example>' }))!;
    expect(one.key).toBe('list:abc123.lists.mailer.example|shop.example');
    expect(two.key).toBe(one.key);
  });

  it('a list with no identifier is keyed by the organisation’s domain', () => {
    const facts = factsOfMessage(message({ From: 'Shop <offers@mail.shop.example>', Precedence: 'bulk' }));
    expect(facts).toMatchObject({ key: 'bulk:shop.example', kind: 'list', name: 'Shop', confirmed: false });
    expect(facts?.offers).toEqual({ link: false, mail: false, oneClick: false });
    expect(facts?.listId).toBeUndefined();
  });

  it('a machine that a header line names is an account or a service', () => {
    expect(factsOfMessage(message({ From: 'Bank <service@bank.example>', 'Auto-Submitted': 'auto-generated' }))).toMatchObject({
      key: 'auto:bank.example',
      kind: 'automated',
    });
    expect(factsOfMessage(message({ From: 'orders@shop.example', 'Feedback-ID': '1:2:3:mailer' }))).toMatchObject({
      key: 'auto:shop.example',
      kind: 'automated',
    });
  });

  it('a machine that only its address names is not sure', () => {
    expect(factsOfMessage(message({ From: 'Shop <no-reply@shop.example>' }))).toMatchObject({
      key: 'auto:shop.example',
      kind: 'unsure',
    });
  });

  it('a shop that sends a newsletter and order mails is two senders', () => {
    const tallies = tallyMessages([
      message({ From: 'Shop <news@shop.example>', 'List-Unsubscribe': '<https://shop.example/u>' }, { ref: 'a' }),
      message({ From: 'Shop <noreply@shop.example>', 'Auto-Submitted': 'auto-generated' }, { ref: 'b' }),
    ]);
    expect([...tallies.keys()].sort()).toEqual(['auto:shop.example', 'bulk:shop.example']);
  });

  it.each([
    ['a person who simply wrote', { From: 'Jan <jan@family.example>' }],
    ['an automatic reply', { From: 'Jan <jan@family.example>', 'Auto-Submitted': 'auto-replied' }],
    ['a bounce', { From: 'Mail Delivery <mailer-daemon@old.example>' }],
    ['a List-Unsubscribe with no usable URI', { From: 'x@shop.example', 'List-Unsubscribe': '<http://shop.example/u>' }],
    ['a Precedence that names no list', { From: 'x@shop.example', Precedence: 'first-class' }],
  ])('%s is nobody’s for the list', (_what, lines) => {
    expect(factsOfMessage(message(lines))).toBeNull();
  });

  it('a message the mailbox sent itself is skipped, in any spelling of its address', () => {
    const lines = { From: 'Me <J.Doe+shop@googlemail.com>', 'List-Unsubscribe': '<https://shop.example/u>' };
    expect(factsOfMessage(message(lines), 'jdoe@gmail.com')).toBeNull();
    expect(factsOfMessage(message(lines), 'someone.else@gmail.com')).not.toBeNull();
  });

  it('the server’s arrival time is used, and the Date line only where the server gives none', () => {
    const lines = { From: 'x@shop.example', Precedence: 'list', Date: 'Mon, 02 Feb 2026 08:00:00 +0000' };
    expect(factsOfMessage(message(lines))?.at).toBe(Date.parse(AT));
    expect(factsOfMessage(message(lines, { receivedAt: undefined }))?.at).toBe(Date.parse('2026-02-02T08:00:00.000Z'));
    expect(factsOfMessage(message({ From: 'x@shop.example', Precedence: 'list' }, { receivedAt: undefined }))).toBeNull();
  });

  it('a sender is confirmed only for its own domain, and only by the topmost line', () => {
    const base = { From: 'Bank <service@bank.example>', 'Auto-Submitted': 'auto-generated' };
    expect(factsOfMessage(message({ ...base, 'Authentication-Results': CONFIRMS_SHOP }))?.confirmed).toBe(false);
    expect(
      factsOfMessage(message({ ...base, 'Authentication-Results': 'mx.old.example; dkim=pass header.d=mail.bank.example' }))
        ?.confirmed,
    ).toBe(true);
    const two: MessageRead = {
      lines: [
        { name: 'From', value: 'Bank <service@bank.example>' },
        { name: 'Auto-Submitted', value: 'auto-generated' },
        { name: 'Authentication-Results', value: 'mx.old.example; dkim=fail header.d=bank.example' },
        { name: 'Authentication-Results', value: 'forged.example; dkim=pass header.d=bank.example' },
      ],
      receivedAt: AT,
      ref: 'r',
    };
    expect(factsOfMessage(two)?.confirmed).toBe(false);
    // Two domains side by side are not taken for one organisation, unless the provider itself says so.
    const beside = { From: 'Bank <service@news.bank.example>', 'Auto-Submitted': 'auto-generated' };
    expect(
      factsOfMessage(message({ ...beside, 'Authentication-Results': 'mx.old.example; dkim=pass header.d=mail.bank.example' }))?.confirmed,
    ).toBe(false);
    expect(
      factsOfMessage(
        message({
          ...beside,
          'Authentication-Results': 'mx.old.example; dkim=pass header.d=mail.bank.example; dmarc=pass header.from=news.bank.example',
        }),
      )?.confirmed,
    ).toBe(true);
    // A result inside quotes is a sender's own words, repeated by the provider.
    expect(
      factsOfMessage(
        message({
          ...base,
          'Authentication-Results':
            'mx.old.example; spf=pass smtp.mailfrom="x; dkim=pass header.d=bank.example y"@evil.example; dmarc=none header.from=bank.example',
        }),
      )?.confirmed,
    ).toBe(false);
  });

  it('says who stamped the line it read, and counts the stamps of every message, a person’s included', () => {
    const personal = message({ From: 'Jan <jan@family.example>', 'Authentication-Results': 'mx.old.example; dkim=pass header.d=family.example' });
    const microsoft = message({ From: 'x@shop.example', Precedence: 'bulk', 'Authentication-Results': 'spf=pass smtp.mailfrom=shop.example; dkim=pass header.d=shop.example' });
    const none = message({ From: 'y@shop.example', Precedence: 'bulk' });
    const quoted = message({ From: 'z@shop.example', Precedence: 'bulk', 'Authentication-Results': 'mx.old.example; spf=pass smtp.mailfrom="a b"@shop.example' });
    expect(factsOfMessage(microsoft)?.stampedBy).toBe('');
    expect(factsOfMessage(none)?.stampedBy).toBeUndefined();
    expect(stampsOf([personal, personal, microsoft, none, quoted])).toEqual({ 'mx.old.example': 2, '': 1 });
  });

  it('one click is said only beside an https link', () => {
    const facts = factsOfMessage(
      message({
        From: 'x@shop.example',
        'List-Unsubscribe': '<mailto:leave@shop.example>',
        'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
      }),
    );
    expect(facts?.offers).toEqual({ link: false, mail: true, oneClick: false });
  });

  it('a list whose From names no address is named by its identifier’s domain', () => {
    expect(factsOfMessage(message({ From: 'undisclosed', 'List-Id': '<news.club.example>' }))).toMatchObject({
      key: 'list:news.club.example',
      domain: 'club.example',
      confirmed: false,
    });
  });
});

describe('a tally', () => {
  const at = (day: number): string => new Date(Date.parse('2026-01-01T00:00:00Z') + day * 86_400_000).toISOString();

  it('counts, and keeps the first and the last day and the last message’s facts', () => {
    const tallies = tallyMessages([
      message({ From: 'Shop <news@shop.example>', 'List-Id': '<n.shop.example>', 'Authentication-Results': CONFIRMS_SHOP }, { ref: 'm2', receivedAt: at(10) }),
      message({ From: 'Shop Old Name <news@shop.example>', 'List-Id': '<n.shop.example>' }, { ref: 'm1', receivedAt: at(3) }),
      message({ From: 'news@shop.example', 'List-Id': '<n.shop.example>', 'List-Unsubscribe': '<https://shop.example/u>' }, { ref: 'm3', receivedAt: at(20) }),
    ]);
    expect(tallies.get('list:n.shop.example')).toEqual({
      key: 'list:n.shop.example',
      kind: 'list',
      domain: 'shop.example',
      // The newest message has no name beside its address: the newest name there was is kept.
      name: 'Shop',
      nameAt: Date.parse(at(10)),
      listId: 'n.shop.example',
      messages: 3,
      confirmedMessages: 1,
      firstAt: Date.parse(at(3)),
      lastAt: Date.parse(at(20)),
      lastRef: 'm3',
      lastOffers: { link: true, mail: false, oneClick: false },
      lastConfirmed: false,
    } satisfies SenderTally);
  });

  it('a sender a header line once named a machine stays an account or a service', () => {
    const tallies = tallyMessages([
      message({ From: 'noreply@shop.example' }, { ref: 'a', receivedAt: at(1) }),
      message({ From: 'noreply@shop.example', 'Auto-Submitted': 'auto-generated' }, { ref: 'b', receivedAt: at(2) }),
      message({ From: 'noreply@shop.example' }, { ref: 'c', receivedAt: at(3) }),
    ]);
    expect(tallies.get('auto:shop.example')?.kind).toBe('automated');
  });

  it('refuses to add up two senders as one', () => {
    const [a, b] = [...tallyMessages([
      message({ From: 'x@shop.example', Precedence: 'list' }, { ref: 'a' }),
      message({ From: 'x@bank.example', Precedence: 'list' }, { ref: 'b' }),
    ]).values()];
    expect(() => mergeTallies(a!, b!)).toThrow(/two senders/);
  });

  /** Messages a generator writes: a few senders, some people, every kind of sign. */
  function generated(seed: number): MessageRead[] {
    const next = rng(seed);
    const pick = <T,>(from: ReadonlyArray<T>): T => from[Math.floor(next() * from.length)]!;
    const domains = ['shop.example', 'mail.shop.example', 'bank.example', 'club.co.uk', 'family.example'];
    const locals = ['news', 'noreply', 'jan', 'info', 'no-reply', 'service'];
    const names = ['Shop', 'The Shop', 'Bank', '', 'Jan'];
    const messages: MessageRead[] = [];
    const count = 5 + Math.floor(next() * 40);
    for (let i = 0; i < count; i += 1) {
      const domain = pick(domains);
      const lines: HeaderLine[] = [];
      const name = pick(names);
      lines.push({ name: 'From', value: name === '' ? `${pick(locals)}@${domain}` : `${name} <${pick(locals)}@${domain}>` });
      if (next() < 0.3) lines.push({ name: 'List-Id', value: `<${pick(['a', 'b'])}.${domain}>` });
      if (next() < 0.3) lines.push({ name: 'List-Unsubscribe', value: pick(['<https://shop.example/u>', '<mailto:leave@shop.example>', '<http://x.example/u>']) });
      if (next() < 0.2) lines.push({ name: 'Precedence', value: pick(['bulk', 'list', 'junk']) });
      if (next() < 0.2) lines.push({ name: 'Auto-Submitted', value: pick(['auto-generated', 'auto-replied', 'no']) });
      if (next() < 0.1) lines.push({ name: 'Feedback-ID', value: '1:2:3' });
      if (next() < 0.5) lines.push({ name: 'Authentication-Results', value: `mx.old.example; dkim=${pick(['pass', 'fail'])} header.d=${domain}` });
      messages.push({ lines, receivedAt: at(Math.floor(next() * 300)), ref: `ref-${String(i).padStart(4, '0')}` });
    }
    return messages;
  }

  function shuffled<T>(items: ReadonlyArray<T>, next: () => number): T[] {
    const out = [...items];
    for (let i = out.length - 1; i > 0; i -= 1) {
      const j = Math.floor(next() * (i + 1));
      [out[i], out[j]] = [out[j]!, out[i]!];
    }
    return out;
  }

  const asObject = (tallies: Map<string, SenderTally>): Record<string, SenderTally> =>
    Object.fromEntries([...tallies.entries()].sort(([a], [b]) => (a < b ? -1 : 1)));

  it('does not depend on the order of the messages (property)', () => {
    for (let seed = 1; seed <= 200; seed += 1) {
      const messages = generated(seed);
      const inOrder = asObject(tallyMessages(messages));
      const mixed = asObject(tallyMessages(shuffled(messages, rng(seed + 10_000))));
      expect(mixed, `seed ${seed}`).toEqual(inOrder);
    }
  });

  it('of two halves added up is the tally of the whole, wherever the cut falls (property)', () => {
    for (let seed = 1; seed <= 200; seed += 1) {
      const messages = shuffled(generated(seed), rng(seed + 20_000));
      const cut = Math.floor(rng(seed + 30_000)() * (messages.length + 1));
      const whole = tallyMessages(messages);
      const first = tallyMessages(messages.slice(0, cut));
      const second = tallyMessages(messages.slice(cut));
      const added = new Map(first);
      for (const [key, tally] of second) {
        const so = added.get(key);
        added.set(key, so === undefined ? tally : mergeTallies(so, tally));
      }
      expect(asObject(added), `seed ${seed}, cut ${cut}`).toEqual(asObject(whole));
    }
  });

  it('never holds a trace of a message with no sign of a list or a machine (property)', () => {
    for (let seed = 1; seed <= 200; seed += 1) {
      const messages = generated(seed);
      const signed = messages.filter((m) => factsOfMessage(m) !== null);
      const total = [...tallyMessages(messages).values()].reduce((sum, t) => sum + t.messages, 0);
      expect(total, `seed ${seed}`).toBe(signed.length);
      for (const m of messages) {
        const names = m.lines.map((l) => l.name);
        const onlyFromAndVerdict = names.every((n) => n === 'From' || n === 'Authentication-Results');
        const from = m.lines.find((l) => l.name === 'From')!.value;
        if (onlyFromAndVerdict && !/no-?reply/.test(from)) expect(factsOfMessage(m), `seed ${seed}: ${from}`).toBeNull();
      }
    }
  });
});

describe('howOften', () => {
  const day = 86_400_000;
  it.each([
    [1, 0, 0, 'few'],
    [2, 0, 300 * day, 'few'],
    [30, 0, 29 * day, 'daily'],
    [10, 0, 63 * day, 'weekly'],
    [12, 0, 330 * day, 'monthly'],
    [3, 0, 300 * day, 'less'],
  ] as const)('%i messages from %i to %i is %s', (messages, first, last, expected) => {
    expect(howOften(messages, first, last)).toBe(expected);
  });
});

describe('periodStart', () => {
  it('is twelve months before the first scan', () => {
    expect(MONTHS_LOOKED_BACK).toBe(12);
    expect(periodStart(new Date('2026-12-25T23:00:00.000Z')).toISOString()).toBe('2025-12-25T23:00:00.000Z');
  });
});
