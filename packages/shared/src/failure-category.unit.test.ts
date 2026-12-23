// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * The classifier, against messages the product has actually produced
 * (workplan 0110 T3).
 *
 * The fixtures below are real shapes, not invented ones: Google's
 * `invalid_grant` body, the IMAP `AUTHENTICATIONFAILED` response code, Node's
 * socket errors, and this product's own budget refusal. A classifier tested
 * only against strings written by its author classifies its author's
 * imagination.
 */

import { describe, it, expect } from 'vitest';
import {
  FAILURE_CATEGORIES,
  classifyFailure,
  isFailureCategory,
  type FailureSide,
} from './failure-category.ts';

describe('the credential no longer works', () => {
  it("recognises Google's invalid_grant, the seven-day trap's own words", () => {
    expect(
      classifyFailure(
        'Google refused the token request (400): {"error":"invalid_grant",' +
          '"error_description":"Token has been expired or revoked."}',
      ),
    ).toBe('auth_expired');
  });

  it('recognises the IMAP response code (RFC 5530), not just HTTP', () => {
    expect(classifyFailure('[AUTHENTICATIONFAILED] Invalid credentials (Failure)')).toBe(
      'auth_expired',
    );
  });

  it('recognises a bare 401 from a DAV target', () => {
    expect(classifyFailure('PROPFIND https://dav.example/cal/ failed: 401 Unauthorized')).toBe(
      'auth_expired',
    );
  });
});

describe('the provider asked us to slow down', () => {
  it('recognises a 429', () => {
    expect(classifyFailure('GET /messages failed: 429 Too Many Requests')).toBe('rate_limited');
  });

  it('BEATS auth when a message carries both — waiting is the right remedy', () => {
    // The case the ordering exists for: a 429 while refreshing a token
    // mentions both. Telling somebody to reconnect a working credential
    // sends them to do damage; telling them to wait costs a minute.
    expect(classifyFailure('429 rate limit refreshing token: invalid_grant retry later')).toBe(
      'rate_limited',
    );
  });
});

describe('a daily ceiling is spent', () => {
  it("recognises Gmail's daily limit", () => {
    expect(
      classifyFailure('Gmail IMAP: daily limit exceeded for this account, try again tomorrow'),
    ).toBe('quota_exceeded');
  });

  it("BEATS rate limiting — 'until tomorrow' and 'in a minute' are different instructions", () => {
    expect(classifyFailure('429: user rate limit exceeded — daily limit for this account')).toBe(
      'quota_exceeded',
    );
  });

  it("recognises this product's OWN refusal before the provider locks out (0090 T4)", () => {
    expect(
      classifyFailure(
        'refusing to start: this pass would exceed the 2500 MB bytes per day ceiling',
      ),
    ).toBe('quota_exceeded');
  });
});

describe('the network did not reach', () => {
  it.each([
    'connect ECONNREFUSED 10.0.0.4:993',
    'getaddrinfo ENOTFOUND imap.example.invalid',
    'socket hang up',
    'read ECONNRESET',
  ])('recognises %s', (message) => {
    expect(classifyFailure(message)).toBe('network');
  });
});

describe('the target refused the write', () => {
  it('recognises a 403 from a target', () => {
    expect(classifyFailure('PUT /remote.php/dav/ failed: 403 Forbidden')).toBe('target_refused');
  });

  it('is not a full mailbox or insufficient storage, which has a remedy of its own', () => {
    // `target_refused` until 2026-12-23, whose sentence offers no room as one
    // cause of four. `a-destination-that-is-full` holds the rest of it.
    expect(classifyFailure('APPEND failed: mailbox full')).toBe('target_full');
    expect(classifyFailure('507 Insufficient Storage')).toBe('target_full');
  });

  it('does NOT swallow an auth failure, being the broadest matcher', () => {
    // It sits last on purpose: anything above it is a better answer when both
    // fit. A 401 mentioning "rejected" must still read as auth.
    expect(classifyFailure('401 Unauthorized — the server rejected the credentials')).toBe(
      'auth_expired',
    );
  });

  it("reads the 500 that refused two of the owner's contacts (2026-09-17)", () => {
    // VERBATIM from `mailbox_item.last_error` on the live run, and it read
    // `unknown` — whose remedy is "send it to us and we will look" — for the
    // one failure in the whole migration where the reason was in the
    // customer's own destination log.
    expect(
      classifyFailure(
        'PUT failed for /addressbooks/users/admin/address-book/926caf98adce563.vcf ' +
          'with status 500: TypeError — A type error occurred. For more details, ' +
          'please refer to the logs, which provide additional context about the ' +
          'type error.',
        'target',
      ),
    ).toBe('target_refused');
  });

  it('reads the reason phrase as well as the status', () => {
    expect(classifyFailure('500 Internal Server Error')).toBe('target_refused');
  });

  it("reads the 413 that parked the owner's four largest files (2026-10-03)", () => {
    // VERBATIM in shape from the failures queue, Nextcloud answering in the
    // account's language, and it read `unknown`: "We could not classify this
    // one", for a refusal whose remedy is a setting on the destination.
    expect(
      classifyFailure(
        'PUT failed for 2021/Nog uitzoeken Onedrive/VID_20211003_095021.mp4 with status 413: ' +
          'Sabre\\DAV\\Exception\\BadRequest — Verwachte bestandsgrootte van 1401302831 bytes maar ' +
          'gelezen (van Nextcloud-client) en geschreven (naar Nextcloud-opslag) 0 bytes. Kan een ' +
          'netwerkprobleem zijn aan de verzendende kant of een probleem met schrijven naar de opslag ' +
          'aan de serverkant.',
        'target',
      ),
    ).toBe('target_refused');
    // And in Sabre's English, which goes on to suggest "a network problem".
    expect(
      classifyFailure(
        'PUT failed for big.bin with status 413: Sabre\\DAV\\Exception\\BadRequest — Expected filesize ' +
          'of 20971520 bytes but read (from Nextcloud client) and wrote (to Nextcloud storage) 0 bytes. ' +
          'Could either be a network problem on the sending side or a problem writing to the storage on ' +
          'the server side.',
      ),
    ).toBe('target_refused');
  });

  it.each([
    '413 Request Entity Too Large',
    'HTTP 413 Payload Too Large',
    'upload refused: Content Too Large',
  ])('reads a 413 by its reason phrase: %s', (message) => {
    expect(classifyFailure(message)).toBe('target_refused');
  });

  it('reads a 413 on the SOURCE side as a source refusal, and a count of 413 as nothing', () => {
    expect(classifyFailure('GET failed with status 413', 'source')).toBe('source_refused');
    // As with 500: a status, never a bare number.
    expect(classifyFailure('copied 413 files')).toBe('unknown');
  });

  it('reads a 500 on the SOURCE side as a source refusal', () => {
    // The whole point of the sided rules: a destination that was never asked
    // must not be the thing the customer is sent to check.
    expect(classifyFailure('GET failed with status 500', 'source')).toBe('source_refused');
  });

  it('does not read a COUNT of 500 as a server error', () => {
    // Why the rule matches `status 500` and not `\b500\b`. A bare number would
    // turn every message that happens to count to five hundred into a refusal,
    // which is the false diagnosis this module's own rule forbids.
    expect(classifyFailure('copied 500 items')).toBe('unknown');
    expect(classifyFailure('the source holds 500 MB in this folder')).toBe('unknown');
  });

  it('leaves a gateway blip alone — 502, 503 and 504 are not refusals', () => {
    // `target_refused` is NOT self-healing (see SELF_HEALING_CATEGORIES), so
    // reading a proxy hiccup as one would put a working migration on the
    // backoff ladder. They stay `unknown` until a real refusal argues
    // otherwise — except where another rule already answers better.
    expect(classifyFailure('PUT failed with status 502')).toBe('unknown');
    expect(classifyFailure('PUT failed with status 504')).toBe('unknown');
  });
});

describe('unknown is an answer, not a gap', () => {
  it('returns unknown for prose nothing matches', () => {
    expect(classifyFailure('the frobnicator declined to frobnicate')).toBe('unknown');
  });

  it('never throws, whatever it is handed', () => {
    // This runs where a failure is ALREADY being recorded. A classifier that
    // threw would replace a useful error with a useless one.
    for (const input of [undefined, null, 42, {}, [], '', '   ', Symbol('x')]) {
      expect(() => classifyFailure(input)).not.toThrow();
      expect(classifyFailure(input)).toBe('unknown');
    }
  });
});

describe('the vocabulary itself', () => {
  it('is exactly these thirteen', () => {
    // Adding one is a product decision, not a refactor: the test the owner set
    // was "does it change what you do next". This pin is how that stays true —
    // it went red when the two refusals below were added, which is the point.
    //
    // The six became eight on 2026-09-17, on the owner's go-ahead, after a
    // live Drive refusal was shown to a customer as a target problem:
    // "yes, it also makes sense a target might refuse certain fileformats/
    // types and we need to be transparrant about that."
    //
    //   source_refused  the source would not hand it over, so the destination
    //                   is not the account to go and check
    //   format_refused  the destination will not take this KIND of file, which
    //                   is not the same instruction as "free up space"
    //
    // The eight became nine on 2026-09-18, on the owner's choice, after thirty
    // of his files failed under one category with two opposite remedies:
    //
    //   policy_refused  THIS MIGRATION declined it. The source would have
    //                   handed it over, the destination was never asked, and a
    //                   setting on the mapping is what changes the answer.
    //
    // The nine became ten on 2026-09-27, on the owner's choice ("yes 'too
    // large' sounds good"), when a file too large for one pass was first
    // refused before a byte was read (workplan 0143 T4):
    //
    //   too_large       THIS SERVICE declined it. Like policy_refused, nobody
    //                   was asked, but no setting on the mapping changes the
    //                   answer: the file is copied by hand.
    //
    // The ten became eleven on 2026-11-24, on the owner's choice ("yes, build
    // the classification fix"), when our own refusal of an address inside this
    // service's network read `unknown` and was called the provider's message:
    //
    //   internal_address  THIS SERVICE declined to connect. Nobody was asked,
    //                     and the remedy is the account's address.
    //
    // The eleven became twelve on 2026-12-02, on the owner's words for it
    // ("approved", workplan 0182 T10), when our own database refusing our own
    // role was filed `auth_expired` and its remedy sent the reader to
    // reconnect an account that was fine:
    //
    //   fault_on_our_side  THIS SERVICE failed: our own database, or a run's
    //                      fault of ours. No account is in question, and it
    //                      carries on once we have put it right.
    //
    // The twelve became thirteen on 2026-12-23, when a destination with no
    // room left read `quota_exceeded` and said "It resumes tomorrow on its
    // own". Its name and its sentences are a builder's, for the owner to read:
    //
    //   target_full  the destination has no room for it. Somebody makes room
    //                there or gets more, where a day's limit asks nothing.
    //
    // ORDER IS PART OF THE PIN. The refusals sit together and in the order a
    // reader meets them, which is the order the item travels: did we even ask
    // for it, did the source hand it over, did the destination have room for
    // it, did the destination take it, did the destination take this KIND of
    // it.
    expect([...FAILURE_CATEGORIES]).toEqual([
      'auth_expired',
      'rate_limited',
      'quota_exceeded',
      'policy_refused',
      'too_large',
      'internal_address',
      'fault_on_our_side',
      'source_refused',
      'target_full',
      'target_refused',
      'format_refused',
      'network',
      'unknown',
    ]);
  });

  it('recognises its own members and nothing else', () => {
    for (const c of FAILURE_CATEGORIES) expect(isFailureCategory(c)).toBe(true);
    for (const junk of ['', 'AUTH_EXPIRED', 'provider_error', null, 7]) {
      expect(isFailureCategory(junk)).toBe(false);
    }
  });

  it('every category except unknown is reachable, from a message or a statement', () => {
    // A category nothing can produce is a category that lies on the screen.
    //
    // `policy_refused` is reachable only the second way, and that is the point
    // rather than a gap: nothing a provider can say means "this migration's own
    // settings declined it", because no provider was involved. `too_large` is
    // the same: "larger than this service carries" is ours to say, not theirs. It arrives as a
    // STATED category from the code that refused (workplan 0125 T4), which is
    // why the classifier takes one at all.
    //
    // Each case is (message, side) since 2026-09-17, because two of the eight
    // are only reachable WITH a side: the same 403 is a source refusal or a
    // target one depending on which closure threw it, and no wording tells
    // them apart. Written as an explicit arrow rather than `.map(classifyFailure)`
    // — which is how it read until the compiler refused it — because `.map`
    // passes the ARRAY INDEX as the second argument, so element 1 of any such
    // list would be classified with a side of `1`.
    const reached = new Set(
      (
        [
          ['invalid_grant', undefined],
          ['429 too many requests', undefined],
          ['daily limit exceeded', undefined],
          ['403 Forbidden', 'target'],
          ['403 Forbidden', 'source'],
          ['415 unsupported media type', 'target'],
          ['507 Insufficient Storage', 'target'],
          ['ECONNREFUSED', undefined],
        ] as ReadonlyArray<readonly [string, FailureSide | undefined]>
      )
        .map(([message, side]) => classifyFailure(message, side))
        // The stated route, with a message that matches NOTHING, so the only
        // thing that can produce this answer is the statement itself.
        .concat(classifyFailure('a Google Form has no file to copy', 'source', 'policy_refused'))
        .concat(classifyFailure('a file larger than one pass may carry', 'source', 'too_large'))
        .concat(classifyFailure('an address we would not connect to', 'target', 'internal_address'))
        .concat(classifyFailure('our own database could not answer', undefined, 'fault_on_our_side')),
    );
    for (const c of FAILURE_CATEGORIES) {
      if (c === 'unknown') continue;
      expect(reached, `${c} is not reachable from any message`).toContain(c);
    }
  });

  it('a bare `.map(classifyFailure)` cannot compile, and that is load-bearing', () => {
    // The hazard is quiet: `Array.prototype.map` calls back with
    // (value, index, array), so a bare reference would hand the classifier an
    // INDEX where the side goes. Element 0 would be classified unsided and
    // element 1 with side `1` — neither 'source' nor 'target', so every rule
    // would fall through to its target reading and nothing would look wrong.
    //
    // TypeScript refuses it because `number` is not assignable to
    // `FailureSide | undefined`, which is why the signature takes the union
    // and not a `string`. This test states the guarantee; the compiler holds
    // it, and `@ts-expect-error` fails the build if it ever stops holding.
    const messages = ['403 Forbidden', '403 Forbidden'];
    // @ts-expect-error — index is not a FailureSide, and must never become one
    const wrong = messages.map(classifyFailure);
    expect(wrong).toHaveLength(2);
  });
});

describe("Google's rate-limit reasons read as a rate limit (workplan 0143 T10)", () => {
  // Google says "rate limit" with a 403 as often as with a 429, and its
  // sentence can be the quota rule's own words. The reason is the part that
  // is sure, and every rendering of a Google refusal keeps it.
  const PER_MINUTE =
    "Quota exceeded for quota metric 'Queries' and limit 'Queries per minute per user' of service 'drive.googleapis.com'";

  it.each([
    ['a limit per minute, in the words of a daily quota', `Drive API 429 for https://www.googleapis.com/drive/v3/files: rateLimitExceeded — ${PER_MINUTE}`],
    ['the same on a download', `Drive refused the download of "report.pdf" (403): userRateLimitExceeded — ${PER_MINUTE}`],
    ['the GData code alone, on a DAV face', 'PROPFIND failed with status 403: userRateLimitExceeded'],
  ])('%s', (_what, message) => {
    for (const side of [undefined, 'source', 'target'] as const) {
      expect(classifyFailure(message, side)).toBe('rate_limited');
    }
  });

  it('leaves a daily limit a daily limit', () => {
    expect(classifyFailure('Drive API 403 for https://www.googleapis.com/drive/v3/files: dailyLimitExceeded — Daily Limit Exceeded')).toBe(
      'quota_exceeded',
    );
  });
});

/**
 * A FAULT OF OURS IS FILED AS OURS (workplan 0182 T10; the owner, 2026-12-02).
 *
 * Our own database refusing our own role says *password authentication
 * failed*, and the words read `auth_expired`, whose remedy sends the reader to
 * reconnect an account that is fine. The words cannot tell it from a target
 * that refused a login, so the category is stated by what threw it (the
 * filers: `categoryOfWhatThrew` in `@openmig/core`, `isAFaultOfOurs` in the
 * worker), and the statement wins, whatever side is named.
 */
describe('a fault of ours is stated, never read off its words (0182 T10)', () => {
  const OUR_ROLE_REFUSED = 'password authentication failed for user "ledger_writer"';

  it('reads auth_expired by its words alone: why it has to be stated', () => {
    expect(classifyFailure(OUR_ROLE_REFUSED)).toBe('auth_expired');
  });

  it('is fault_on_our_side once stated, with or without a side', () => {
    expect(classifyFailure(OUR_ROLE_REFUSED, undefined, 'fault_on_our_side')).toBe('fault_on_our_side');
    expect(classifyFailure(OUR_ROLE_REFUSED, 'target', 'fault_on_our_side')).toBe('fault_on_our_side');
  });

  it('leaves a target’s expired grant auth_expired', () => {
    expect(classifyFailure('POST /token answered 400: invalid_grant', 'target')).toBe('auth_expired');
  });
});
