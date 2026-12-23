// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * The refusing rate limit in front of the one route anybody can reach.
 *
 * Time is injected, not slept: a test that waits out a real window is a test
 * nobody runs.
 */

import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { createKnockLimiter, knockLimitFromEnv, DEFAULT_KNOCK_LIMIT } from './knock-limit.ts';

describe('createKnockLimiter', () => {
  it('allows up to max in a window, then refuses', () => {
    const limiter = createKnockLimiter({ windowMs: 1000, max: 3 });
    expect(limiter.take('a', 0)).toBe(true);
    expect(limiter.take('a', 100)).toBe(true);
    expect(limiter.take('a', 200)).toBe(true);
    expect(limiter.take('a', 300)).toBe(false);
  });

  it('takes several at once, or none of them', () => {
    const limiter = createKnockLimiter({ windowMs: 1000, max: 5 });
    expect(limiter.take('a', 0, 3)).toBe(true);
    expect(limiter.take('a', 1, 3), 'two are left').toBe(false);
    expect(limiter.take('a', 2, 2), 'and were not taken by the one that did not fit').toBe(true);
    expect(limiter.take('a', 3)).toBe(false);

    expect(limiter.take('b', 4, 6), 'more than a whole window').toBe(false);
    expect(limiter.retryAfterSeconds('b', 4), 'no window was opened for it').toBe(0);
  });

  it('counts each caller separately', () => {
    // The bug that makes a limiter useless: one busy caller locking everyone
    // else out of a public form.
    const limiter = createKnockLimiter({ windowMs: 1000, max: 1 });
    expect(limiter.take('a', 0)).toBe(true);
    expect(limiter.take('a', 1)).toBe(false);
    expect(limiter.take('b', 2)).toBe(true);
  });

  it('opens a fresh window once the old one has passed', () => {
    const limiter = createKnockLimiter({ windowMs: 1000, max: 1 });
    expect(limiter.take('a', 0)).toBe(true);
    expect(limiter.take('a', 999)).toBe(false);
    expect(limiter.take('a', 1000)).toBe(true);
  });

  it('says how long to wait, and says nothing to a caller with no window', () => {
    const limiter = createKnockLimiter({ windowMs: 60_000, max: 1 });
    expect(limiter.retryAfterSeconds('a', 0)).toBe(0);
    limiter.take('a', 0);
    expect(limiter.retryAfterSeconds('a', 0)).toBe(60);
    expect(limiter.retryAfterSeconds('a', 59_500)).toBe(1);
    // Never zero while the window is open — a `Retry-After: 0` invites an
    // immediate retry that will be refused again.
    expect(limiter.retryAfterSeconds('a', 59_999)).toBe(1);
    expect(limiter.retryAfterSeconds('a', 60_000)).toBe(0);
  });

  it('does not hold a caller for ever once they stop', () => {
    // The map is swept lazily; what matters is that an expired window is not
    // consulted, whether or not it has been deleted yet.
    const limiter = createKnockLimiter({ windowMs: 10, max: 1 });
    for (let i = 0; i < 100; i++) expect(limiter.take(`caller-${i}`, i * 100)).toBe(true);
    expect(limiter.take('caller-0', 100_000)).toBe(true);
  });

  it('defaults to a number that can survive being a SERVICE-WIDE cap', () => {
    // The key is `req.ip`, which is the ingress's address unless TRUST_PROXY is
    // set — so on a normal deployment this one bucket is the whole service. At
    // the original 5, the sixth person to ask for an account in an hour was
    // refused, and nothing would have said so. Its own integration test found
    // it: the suite's sixth request 429'd.
    //
    // The floor here is not a style preference. Anything under a couple of
    // dozen an hour cannot serve a launch day through one bucket.
    expect(DEFAULT_KNOCK_LIMIT.max).toBeGreaterThanOrEqual(30);
    expect(DEFAULT_KNOCK_LIMIT.windowMs).toBe(60 * 60 * 1000);
  });
});

describe('knockLimitFromEnv', () => {
  it('uses the default when nothing is configured', () => {
    expect(knockLimitFromEnv({})).toEqual(DEFAULT_KNOCK_LIMIT);
    expect(knockLimitFromEnv({ ACCESS_REQUEST_MAX_PER_HOUR: '' })).toEqual(DEFAULT_KNOCK_LIMIT);
    expect(knockLimitFromEnv({ ACCESS_REQUEST_MAX_PER_HOUR: '   ' })).toEqual(DEFAULT_KNOCK_LIMIT);
  });

  it('takes a configured number', () => {
    expect(knockLimitFromEnv({ ACCESS_REQUEST_MAX_PER_HOUR: '250' })).toEqual({
      windowMs: 60 * 60 * 1000,
      max: 250,
    });
  });

  it('refuses a value somebody clearly meant to set, rather than falling back', () => {
    // Hard rule 9. A typo'd limit that silently becomes the default is a
    // configuration that lies — the operator reads their own value in .env and
    // the service is running on another one.
    for (const bad of ['0', '-1', 'lots', '1.5', 'NaN']) {
      expect(
        () => knockLimitFromEnv({ ACCESS_REQUEST_MAX_PER_HOUR: bad }),
        `${bad} should have been refused`,
      ).toThrow(/positive integer/);
    }
  });

  it('says in its refusal that the cap is usually service-wide', () => {
    // The sentence an operator reads while choosing a number is the only place
    // that fact reaches them at the moment it matters.
    expect(() => knockLimitFromEnv({ ACCESS_REQUEST_MAX_PER_HOUR: 'x' })).toThrow(/TRUST_PROXY/);
  });
});

describe('the premise this number is sized against', () => {
  /**
   * Sixty an hour for the whole service is right for a door only an OPERATOR
   * can open (workplan 0093 T0, invite-only, 2026-08-22). Every knock is a row
   * a person then reads and answers, so the rate a person can keep up with IS
   * the right rate — the database is nowhere near being the constraint.
   *
   * The owner has said what changes when that ends (2026-09-01): self-service
   * means the limit goes up, sized to what the infrastructure supports rather
   * than to what one person can read. This test is where that lands, because a
   * note in a chat window is not a place a number gets re-derived from.
   *
   * It pins the premise rather than the intent: the set of routes anybody on
   * the internet may WRITE through. A new one appearing is the most likely
   * shape of "the front door opened", and it is worth catching on its own
   * merits — an unauthenticated write that nobody noticed is the same class of
   * defect whatever prompted it.
   */
  const ROUTES = join(import.meta.dirname, 'routes');

  const walk = (dir: string, out: string[] = []): string[] => {
    for (const entry of readdirSync(dir)) {
      const p = join(dir, entry);
      if (statSync(p).isDirectory()) walk(p, out);
      else if (entry.endsWith('.ts') && !entry.includes('.test.')) out.push(p);
    }
    return out;
  };

  /**
   * Every `router.post|put|patch|delete` whose registration does not name an
   * `authenticate…` middleware. Read from the source rather than from a list,
   * for the reason `openapi-spec.unit.test.ts` gives about its own table: a
   * hand-kept inventory does not fail when something is missing from it.
   */
  const openWrites = (): string[] => {
    const found: string[] = [];
    for (const file of walk(ROUTES)) {
      const src = readFileSync(file, 'utf8');
      for (const m of src.matchAll(/router\.(post|put|patch|delete)\(/g)) {
        const head = src.slice(m.index + m[0].length, m.index + m[0].length + 220);
        if (head.includes('authenticate')) continue;
        const path = /^\s*(['"`])(.*?)\1/.exec(head);
        found.push(
          `${relative(join(import.meta.dirname), file)} ${m[1]!.toUpperCase()} ${path?.[2] ?? '?'}`,
        );
      }
    }
    return found.sort();
  };

  it('is still a door only an operator can open', () => {
    // Nine, and each is deliberate:
    //
    //   the knock          — this limit's whole subject, and the only one of
    //                        the eight a stranger is *invited* to use
    //   the grant link     — 0108: the link itself is the credential, and the
    //                        route grants nothing without it
    //   the progress link  — 0108 T8 (c): the same kind of credential, and the
    //                        route only takes back the grant its own migration
    //                        holds, calling Google at most once per grant
    //   the Mollie webhook — a payment provider calling us, verified by
    //                        signature rather than by session
    //   the link report    — 0108 T8 (d): either kind of link, authenticated
    //                        by that route's own link middleware, and a ticket
    //                        a person reads, so with limits of its own: three
    //                        a day per link, thirty an hour for every link
    //   the new address,   — 0168 §4.4 (D6), twice: a person's grant link and
    //   by either link       their progress link, each authenticated by its
    //                        page's own link middleware, change the state of
    //                        a row linked to that person and nothing else; it
    //                        starts nothing and sends nothing
    //   the code           — 0172, and 0177 D6: a door only somebody holding
    //                        a code made by a person already let in can use,
    //                        with its own refusing limit (`GIFT_REDEEM_LIMIT`).
    //                        It lets that one person in at once, which is the
    //                        owner's answer; one code per member, and at most
    //                        the Alpha's second number of them in all (0177
    //                        D16), so it is not a self-service signup either
    //   the check          — 0177 §5: the same door's first step, behind the
    //                        same limit. It writes nothing, and only the
    //                        holder of a code made by somebody already let in
    //                        gets a yes
    //   a person's own     — 0174 T3: a person's grant link only, by that
    //   password             page's own link middleware; it tests a password
    //                        the account holder types, with limits of its own
    //                        (thirty tests an hour per caller, five refused
    //                        logins per card per link), and is no signup
    //   the sign-in's      — 0158 T2, twice: `POST /api/session` takes an ID
    //   cookie, set and      token the issuer signed and verifies it as
    //   ended                `authenticate` does, and `POST /api/session/end`
    //                        expires the cookie; each refuses another site's
    //                        request, writes no row, and lets nobody in who
    //                        was not already
    //
    // A TENTH is the question. If it is a self-service signup, this number is
    // no longer sized for the door in front of it, and raising it is only half
    // the change: the key is still `req.ip`, which behind an ingress is the
    // ingress. Set `TRUST_PROXY` so the bucket is per CALLER first, then raise
    // `ACCESS_REQUEST_MAX_PER_HOUR` to a number measured against the relay and
    // the ingress — a bigger global cap is one runaway script away from
    // refusing every real signup, which is the 5/hour defect further along.
    expect(openWrites()).toEqual([
      'routes/access-requests.ts POST /',
      'routes/billing/webhooks.ts POST /mollie',
      'routes/gifts.ts POST /check',
      'routes/gifts.ts POST /redeem',
      // The same door since workplan 0171 T3, at the provider the link asks
      // for: Google's old address is one value of `:provider`, not a new door.
      'routes/grant.ts POST /:link/:provider/authorize',
      'routes/grant.ts PUT /:link/address-changes/:ref',
      'routes/grant.ts PUT /:link/password',
      'routes/link-reports.ts POST /:link/report',
      'routes/session.ts POST /',
      'routes/session.ts POST /end',
      'routes/view.ts POST /:link/withdraw',
      'routes/view.ts PUT /:link/address-changes/:ref',
    ]);
  });

  it('still says sixty, so a change to it comes past the note above', () => {
    expect(DEFAULT_KNOCK_LIMIT.max).toBe(60);
    expect(DEFAULT_KNOCK_LIMIT.windowMs).toBe(60 * 60 * 1000);
  });
});
