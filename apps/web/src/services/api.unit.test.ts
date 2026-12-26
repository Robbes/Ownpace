// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * Regression test for the 401 handler: it must clear ALL auth state the page
 * keeps (the zustand-persisted store), so `isAuthenticated` never stays stale
 * after an unauthorized response. The sign-in itself is a cookie no script
 * reads (workplan 0158 T2), and no `auth_token` key is written any more.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { z } from 'zod';
import { z as zm } from 'zod/mini';
import apiClient, { onUnauthorized, referenceIn, serverMessage, unreadableAnswer } from './api.ts';
import { publishLocale } from '../i18n/active-locale.ts';
import { forgetUnreadableAnswers } from './unreadable-answer.ts';
import { forgetRecentErrors, recentErrors } from './recent-errors.ts';
import { onAskServedBuild } from './served-build.ts';
import axios, { AxiosError, AxiosHeaders, type AxiosAdapter } from 'axios';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { useAuthStore } from '../stores/auth-store.ts';

describe('onUnauthorized (401 handler)', () => {
  beforeEach(() => {
    localStorage.clear();
    useAuthStore.getState().logout();
    // Replace jsdom's location with a plain stub so the redirect just sets a
    // property (jsdom otherwise logs "Not implemented: navigation").
    Object.defineProperty(globalThis, 'location', {
      value: { href: '' },
      writable: true,
      configurable: true,
    });
  });

  it('clears the persisted auth store, and no token was ever written to the browser’s storage', () => {
    useAuthStore.getState().login({ id: 'u1', email: 'u@x.io', name: 'U', role: 'admin' }, 't1');
    expect(useAuthStore.getState().isAuthenticated).toBe(true);
    expect(localStorage.getItem('auth_token')).toBeNull();

    onUnauthorized();

    // The store reset: no stale isAuthenticated.
    const s = useAuthStore.getState();
    expect(s.isAuthenticated).toBe(false);
    expect(s.user).toBeNull();
    expect(s.tenantId).toBeNull();
  });
});

/**
 * `serverMessage` reads the one shape every refusal answers (workplan 0182 T7).
 *
 * The routes were split roughly 44/24 between `{error, message}` and
 * `{error, reason}`, and every connections route was in the second group. The
 * helper only knew the first, so it fell through to `error`, and the
 * delete-in-use refusal, whose whole job is to name the migrations blocking the
 * delete, rendered as the bare code `in_use` (workplan 0068). Both editions say
 * why in `message` since 0182 T3 and T4, and `error` is always a code, which is
 * no sentence for a person: since T7 this reads `message` and `messageNl` and
 * nothing else, and a body that says neither is said as one with no body.
 */
describe('serverMessage', () => {
  const axiosErr = (data: unknown) =>
    Object.assign(new Error('Request failed with status code 409'), {
      isAxiosError: true,
      response: { data },
    });

  it('says `message`, the sentence every refusal says', () => {
    expect(serverMessage(axiosErr({ error: 'x', message: 'The named sentence.' }))).toBe(
      'The named sentence.',
    );
  });

  it('never renders the bare error CODE while a sentence is present', () => {
    // The regression in one line: `in_use` is a label for us, not an answer
    // for the person who just pressed Delete.
    expect(serverMessage(axiosErr({ error: 'in_use', message: 'Still used by “Acme mail”.' }))).toBe(
      'Still used by “Acme mail”.',
    );
  });

  it('reads none of the old fields: `reason`, `hint` and a validation\'s `details` are no sentence of the refusal (0182 T7)', () => {
    expect(serverMessage(axiosErr({ error: 'in_use', reason: 'Still used by “Acme mail”.' }))).toBe(
      'Request failed with status code 409',
    );
    expect(serverMessage(axiosErr({ error: 'not_running', hint: 'Confirm the migration first.' }))).toBe(
      'Request failed with status code 409',
    );
    expect(serverMessage(axiosErr({ error: 'invalid_body', details: [{ message: 'Name is required' }] }))).toBe(
      'Request failed with status code 409',
    );
    // Where a body says both, the sentence is `message`'s.
    expect(serverMessage(axiosErr({ error: 'x', message: 'The sentence.', reason: 'Another.' }))).toBe('The sentence.');
  });

  it('never says the code, which is no sentence: a body with only a code is said as one with no body (0182 T7)', () => {
    expect(serverMessage(axiosErr({ error: 'in_use' }))).toBe('Request failed with status code 409');
    expect(serverMessage(axiosErr({ error: 'Unknown mapping' }))).toBe('Request failed with status code 409');
  });

  it('falls back to the transport message when there is no body', () => {
    expect(serverMessage(axiosErr(undefined))).toBe('Request failed with status code 409');
  });
});

/**
 * NOTHING OF OURS ANSWERED (the owner, 2026-10-14).
 *
 * With no answer at all, or a gateway's 502, 503 or 504 with no sentence in
 * it, the only words were axios's own English: *Network Error*, *timeout of
 * 30000ms exceeded*, *Request failed with status code 502*. A Dutch tester
 * read them on a Dutch screen, under some seventy call sites. They are the
 * dictionary's sentence now, in the reader's language, and still a failure.
 */
describe('serverMessage — when nothing of ours answered', () => {
  const EN = 'The service could not be reached. Check your connection and try again.';
  const NL = 'De dienst was niet bereikbaar. Controleer uw verbinding en probeer het opnieuw.';
  const config = { headers: new AxiosHeaders() };
  const answered = (status: number, data: unknown) =>
    new AxiosError(`Request failed with status code ${status}`, 'ERR_BAD_RESPONSE', config, {}, {
      status,
      statusText: '',
      headers: {},
      config,
      data,
    });
  const noAnswer = () => new AxiosError('Network Error', AxiosError.ERR_NETWORK, config, {});
  const timedOut = () => new AxiosError('timeout of 30000ms exceeded', AxiosError.ECONNABORTED, config, {});

  let warned: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    warned = vi.spyOn(console, 'warn').mockImplementation(() => {});
  });
  afterEach(() => {
    publishLocale('en');
    warned.mockRestore();
  });

  for (const [locale, sentence] of [['en', EN], ['nl', NL]] as const) {
    it(`${locale}: a 502 without a body, an HTML 504 and a network error are the dictionary's sentence`, () => {
      publishLocale(locale);
      expect(serverMessage(answered(502, undefined))).toBe(sentence);
      expect(serverMessage(answered(504, '<html><body>504 Gateway Time-out</body></html>'))).toBe(sentence);
      expect(serverMessage(answered(503, ''))).toBe(sentence);
      expect(serverMessage(noAnswer())).toBe(sentence);
      expect(serverMessage(timedOut())).toBe(sentence);
    });
  }

  it("keeps axios's own words in the console, and nothing of the request", () => {
    const err = noAnswer();
    err.config!.headers.Authorization = 'Bearer secret-token';
    serverMessage(err);
    expect(warned).toHaveBeenCalledWith('no answer from the API:', 'ERR_NETWORK', 'Network Error');
    expect(JSON.stringify(warned.mock.calls)).not.toContain('secret-token');
    serverMessage(answered(502, undefined));
    expect(warned).toHaveBeenLastCalledWith(
      'no answer from the API:',
      502,
      'Request failed with status code 502',
    );
  });

  it("still prefers a sentence of ours when a 503 carries one", () => {
    expect(serverMessage(answered(503, { error: 'paused', message: 'Ownpace is being updated.' }))).toBe(
      'Ownpace is being updated.',
    );
  });

  it('leaves other answers without a body as they were, and a cancelled request is not unreachable', () => {
    expect(serverMessage(answered(500, undefined))).toBe('Request failed with status code 500');
    expect(serverMessage(new AxiosError('canceled', AxiosError.ERR_CANCELED, config, {}))).toBe('canceled');
    expect(warned).not.toHaveBeenCalled();
  });
});

/**
 * A FAULT OF OURS, IN THE READER'S LANGUAGE (the UX sweep, 2026-10-17).
 *
 * Every 500 goes through `serverFault`, whose sentence is English only, so a
 * Dutch list said *De migratielijst kon niet worden geladen.* over *Something
 * went wrong listing your migrations — …*. A fault that carries a reference is
 * ours to word, as an unreachable service is, and keeps the reference in the
 * same capitalised form so it can still be quoted and found.
 */
describe('serverMessage — a fault on our side', () => {
  const config = { headers: new AxiosHeaders() };
  const answered = (status: number, data: unknown) =>
    new AxiosError(`Request failed with status code ${status}`, 'ERR_BAD_RESPONSE', config, {}, {
      status,
      statusText: '',
      headers: {},
      config,
      data,
    });
  /** `serverFault`'s 500, as the writer's 500 case answers it (workplan 0182 T3). */
  const FAULT = {
    error: 'list_failed',
    message:
      'Something went wrong listing your migrations — this is a fault on our side, not something your ' +
      'input caused. Reference 1a2b3c4d: mention it when you contact us.',
  };
  afterEach(() => publishLocale('en'));

  it('en: our sentence, with the reference', () => {
    publishLocale('en');
    expect(serverMessage(answered(500, FAULT))).toBe(
      'Something went wrong on our side, not something your input caused. Try again in a moment. Reference 1a2b3c4d: mention it when you contact us.',
    );
  });

  it('nl: our sentence in Dutch, with the reference', () => {
    publishLocale('nl');
    expect(serverMessage(answered(500, FAULT))).toBe(
      'Er ging bij ons iets mis, niet door iets wat u invoerde. Probeer het zo opnieuw. Referentie 1a2b3c4d: noem die als u contact met ons opneemt.',
    );
  });

  it('leaves a 500 without a reference, and another answer that quotes one, as the server said them', () => {
    expect(serverMessage(answered(500, { error: 'x', message: 'Something else went wrong.' }))).toBe(
      'Something else went wrong.',
    );
    // A 500 that quotes a reference in a sentence other than `serverFault`'s is not ours to reword.
    expect(serverMessage(answered(500, { error: 'x', message: 'Oops. Reference 0a0b0c0d; see the log.' }))).toBe(
      'Oops. Reference 0a0b0c0d; see the log.',
    );
    expect(serverMessage(answered(409, { error: 'x', message: 'Busy. Reference 1a2b3c4d.' }))).toBe(
      'Busy. Reference 1a2b3c4d.',
    );
    // A report that could not be delivered says what became of what was written,
    // as `message` since 0182 T3.
    const notDelivered =
      'Your report could not be delivered just now. What you wrote is still in the form: try again in a moment. Reference 0a1b2c3d.';
    expect(serverMessage(answered(502, { error: 'report_not_delivered', message: notDelivered }))).toBe(notDelivered);
  });

  it('finds the reference in `message`, where every fault says it', () => {
    expect(referenceIn(answered(500, FAULT))).toBe('1a2b3c4d');
    expect(referenceIn(answered(500, { message: 'Oops. Reference 0a0b0c0d; see the log.' }))).toBe('0a0b0c0d');
    expect(referenceIn(answered(500, { message: 'No reference here.' }))).toBeUndefined();
    expect(referenceIn(new Error('Reference 1a2b3c4d'))).toBeUndefined();
  });

  it("says the appliance's fault in the appliance's own sentence, from its `message` (0182 T7)", () => {
    // The appliance's catch, in the one shape: it said its sentence as `error`. Its owner runs it, so
    // its sentence sends them to its log, not to us (the owner, 2026-12-02, "a"): it is said as served,
    // in either language, and its reference is still found for a problem report.
    const appliance = {
      error: 'unhandled',
      message:
        'Something went wrong answering this request — this is a fault in the appliance, not something your ' +
        'input caused. Reference 5e6f7a8b: its log has the detail under it.',
    };
    publishLocale('en');
    expect(serverMessage(answered(500, appliance))).toBe(appliance.message);
    publishLocale('nl');
    expect(serverMessage(answered(500, appliance))).toBe(appliance.message);
    expect(referenceIn(answered(500, appliance))).toBe('5e6f7a8b');
    // The sentence in `error`, as the appliance answered it until T7, is no sentence of the fault.
    expect(referenceIn(answered(500, { error: appliance.message }))).toBeUndefined();
  });

  it('reads no reference out of `reason`, which no fault answers since it became the writer\'s 500 case (0182 T3)', () => {
    expect(referenceIn(answered(500, { error: 'list_failed', reason: 'Something went wrong. Reference 1a2b3c4d.' }))).toBeUndefined();
  });
});

/**
 * AN ANSWER THE PAGE'S SCHEMA REFUSED (reported 2026-09-29).
 *
 * A zod error's message is the JSON of its issues, and every screen showing
 * `serverMessage(err)` under a failed read of a parsed answer showed that
 * JSON. It is ours to word, in the reader's language (the owner's sentence,
 * 2026-09-29), with a reference the server is told once, with the first
 * issue's code and where it sat (the owner's "Log it"). The page-level cases,
 * on the reported Migrations list, are in
 * `pages/an-answer-the-page-could-not-read.unit.test.tsx`.
 */
/**
 * A refusal that brings its own Dutch. The migration cap answers its 409 with
 * `message` and `messageNl` (2026-10-14), the shape the link refusals already
 * use; *Start a migration* shows it through `serverMessage`, which used to
 * read `message` only, so a Dutch tester read the cap in English.
 */
describe('serverMessage — a refusal with its own Dutch', () => {
  const config = { headers: new AxiosHeaders() };
  const refused = (data: unknown) =>
    new AxiosError('Request failed with status code 409', 'ERR_BAD_REQUEST', config, {}, {
      status: 409,
      statusText: '',
      headers: {},
      config,
      data,
    });
  const CAP = {
    error: 'migration_cap',
    message: 'This organisation has 6 migrations that are not finished, and may have 6 at once.',
    messageNl: 'Deze organisatie heeft 6 migraties die nog niet zijn afgerond, en mag er 6 tegelijk hebben.',
  };
  afterEach(() => publishLocale('en'));

  it('nl: the Dutch half', () => {
    publishLocale('nl');
    expect(serverMessage(refused(CAP))).toBe(CAP.messageNl);
  });
  it('en: the English half', () => {
    publishLocale('en');
    expect(serverMessage(refused(CAP))).toBe(CAP.message);
  });
  it('nl, with no Dutch or an empty one: the English as said', () => {
    publishLocale('nl');
    expect(serverMessage(refused({ message: CAP.message }))).toBe(CAP.message);
    expect(serverMessage(refused({ message: CAP.message, messageNl: '' }))).toBe(CAP.message);
  });
});

/**
 * THE RATE LIMIT IN THE READER'S LANGUAGE (workplan 0182 T2, T3 and T7).
 *
 * The API's rate limit answered its 429 with `message`, and with `reason` and
 * `reasonNl` beside it, and no `messageNl`. `serverMessage` read `message`
 * first and never read `reasonNl`, so every page that says a 429 through it
 * said it in English to a Dutch reader; T2 made it read that pair. Since T3's
 * last group the limiter answers in the one shape, `message` and `messageNl`
 * (`apps/api/src/api-rate-limit.ts`), and since T7 the old pair is read no
 * more: no server answers it. The body below is the limiter's, word for word,
 * and the first case holds it to the limiter's source, so the two cannot
 * drift apart unseen.
 */
describe('serverMessage — the rate limit in Dutch, as `messageNl` (0182 T2, T7)', () => {
  const config = { headers: new AxiosHeaders() };
  const refused = (status: number, data: unknown) =>
    new AxiosError(`Request failed with status code ${status}`, 'ERR_BAD_REQUEST', config, {}, {
      status,
      statusText: '',
      headers: {},
      config,
      data,
    });
  const EN =
    'That is more requests than we expected from one place in a minute. Wait a moment, then try again. Nothing is lost.';
  const NL =
    'Dat waren meer verzoeken dan wij in een minuut van één plek verwachten. Wacht even en probeer het dan opnieuw. Er gaat niets verloren.';
  /** What the limiter answers: `{ error: 'rate_limited', ...messagePair(API_TOO_MANY_REQUESTS) }`. */
  const TOO_MANY = { error: 'rate_limited', message: EN, messageNl: NL };
  /** What it answered until 0182 T3's last group: the Dutch as `reasonNl`, beside a `reason` that is `message`. */
  const OLD_PAIR = { error: 'Too many requests', message: EN, reason: EN, reasonNl: NL };
  afterEach(() => publishLocale('en'));

  it('reads the limiter\'s own sentences, in both languages, in the one shape', () => {
    const limiter = readFileSync(join(import.meta.dirname, '..', '..', '..', 'api', 'src', 'api-rate-limit.ts'), 'utf8');
    expect(limiter).toContain(`en: '${EN}'`);
    expect(limiter).toContain(`nl: '${NL}'`);
    expect(limiter).toContain("error: 'rate_limited', ...messagePair(API_TOO_MANY_REQUESTS)");
    expect(limiter).not.toContain('reasonPair');
  });
  it('nl: the rate limit is said in Dutch', () => {
    publishLocale('nl');
    expect(serverMessage(refused(429, TOO_MANY))).toBe(NL);
  });
  it('en: the rate limit is said in English', () => {
    publishLocale('en');
    expect(serverMessage(refused(429, TOO_MANY))).toBe(EN);
  });
  it('nl: the old pair is read no more: a `reasonNl` is no Dutch of the refusal, only `messageNl` is (0182 T7)', () => {
    publishLocale('nl');
    expect(serverMessage(refused(429, OLD_PAIR))).toBe(EN);
    const inUse = { error: 'in_use', reason: 'In use by a migration.', reasonNl: 'In gebruik door een migratie.' };
    expect(serverMessage(refused(409, inUse))).toBe('Request failed with status code 409');
  });
  it('nl, with no Dutch or an empty one: the English as said', () => {
    publishLocale('nl');
    expect(serverMessage(refused(429, { ...TOO_MANY, messageNl: '' }))).toBe(EN);
    expect(serverMessage(refused(429, { error: 'rate_limited', message: EN }))).toBe(EN);
  });
});

describe('serverMessage — an answer the page could not read', () => {
  const refusal = (schema: z.ZodType, value: unknown): unknown => {
    const result = schema.safeParse(value);
    if (result.success) throw new Error('the schema accepted the value');
    return result.error;
  };
  const DOMAINS = z.object({ domains: z.array(z.enum(['email', 'calendar', 'contact'])) }).array();
  const reported = () => refusal(DOMAINS, [{ domains: ['email'] }, { domains: ['email', 'contacts'] }]);
  const EN =
    /^The server answered in a form this page does not know\. Reload the page; if it stays like this, report it to support, and mention: reference ([0-9a-f]{8})\.$/;
  const NL =
    /^De server antwoordde in een vorm die deze pagina niet kent\. Laad de pagina opnieuw; blijft het zo, meld dit en geef daarbij het volgende door: referentie ([0-9a-f]{8})\.$/;

  const sent = vi.fn(async (_url: string, _init?: RequestInit) => new Response(null, { status: 204 }));
  /** Every report sent, as the server receives it. */
  const reports = () => sent.mock.calls.map(([url, init]) => ({ url, body: JSON.parse(String(init?.body)) }));
  /** The reports leave after the render, not during it. */
  const leave = () => new Promise((resolve) => setTimeout(resolve, 0));

  beforeEach(() => {
    sent.mockClear();
    vi.stubGlobal('fetch', sent);
    forgetUnreadableAnswers();
    forgetRecentErrors();
    Object.defineProperty(globalThis, 'location', {
      value: { href: '', pathname: '/people/0e320000-e29b-41d4-a716-446655440001' },
      writable: true,
      configurable: true,
    });
  });
  afterEach(() => {
    publishLocale('en');
    vi.unstubAllGlobals();
  });

  it('says the owner’s sentence in English with a reference, and no JSON', () => {
    const said = serverMessage(reported());
    expect(said).toMatch(EN);
    expect(said).not.toContain('"code":');
    expect(said).not.toContain('[');
  });

  it('says it in Dutch when the screen is in Dutch', () => {
    publishLocale('nl');
    const said = serverMessage(reported());
    expect(said).toMatch(NL);
    expect(said).not.toContain('"code":');
  });

  it('tells the server once, under the reference on screen, with the code, where, the page and the build', async () => {
    const reference = EN.exec(serverMessage(reported()))![1];
    await leave();

    expect(reports()).toEqual([
      {
        url: '/api/unreadable-answers',
        body: {
          reference,
          code: 'invalid_value',
          path: '1.domains.1',
          page: '/people/:id',
          build: { version: expect.any(String), commit: expect.any(String) },
        },
      },
    ]);
  });

  it('keeps one number for one failure, as a screen that polls meets it again', async () => {
    const first = serverMessage(reported());
    const again = serverMessage(reported());
    await leave();

    expect(again).toBe(first);
    expect(sent).toHaveBeenCalledTimes(1);
  });

  it('gives another failure its own number, and forgets them all on signing out', async () => {
    const one = EN.exec(serverMessage(reported()))![1];
    const other = EN.exec(serverMessage(refusal(DOMAINS, '<html>502</html>')))![1];
    await leave();
    expect(other).not.toBe(one);
    // A proxy's HTML page answered with a 200 is refused as a whole.
    expect(reports().map((r) => r.body.path)).toEqual(['1.domains.1', '']);

    forgetUnreadableAnswers();
    expect(EN.exec(serverMessage(reported()))![1]).not.toBe(one);
  });

  it('asks at once whether the site serves a newer page, the likeliest cause', async () => {
    const asked = vi.fn();
    const stop = onAskServedBuild(asked);
    serverMessage(reported());
    serverMessage(reported());
    await leave();
    stop();

    expect(asked).toHaveBeenCalledTimes(1);
  });

  it('hands the reference to a problem report, as a fault of ours', () => {
    const reference = EN.exec(serverMessage(reported()))![1];
    expect(recentErrors()).toEqual([{ reference, code: 'answer_unreadable' }]);
  });

  it('says the sentence all the same when the server cannot be told', async () => {
    sent.mockImplementation(async () => {
      throw new TypeError('Failed to fetch');
    });
    expect(serverMessage(reported())).toMatch(EN);
    await leave();
  });

  it('recognises a zod error from the core and mini builds too', () => {
    const mini = zm.object({ n: zm.number() }).safeParse({ n: 'one' });
    expect(mini.success).toBe(false);
    expect(unreadableAnswer(mini.error)).toEqual({ code: 'invalid_type', path: 'n' });
  });

  it('is not an unreadable answer when the server refused with its own words', () => {
    // The Axios refusal keeps the server's sentence; the cases above this
    // block hold that for every shape it reads.
    const axiosRefusal = Object.assign(new Error('Request failed with status code 400'), {
      isAxiosError: true,
      response: { data: { error: 'invalid_body', message: 'Name is required.', details: [{ message: 'Name is required.' }] } },
    });
    expect(unreadableAnswer(axiosRefusal)).toBeNull();
    expect(serverMessage(axiosRefusal)).toBe('Name is required.');
    expect(unreadableAnswer(new Error('plain'))).toBeNull();
    expect(serverMessage(new Error('plain'))).toBe('plain');
    expect(sent).not.toHaveBeenCalled();
  });
});

/**
 * THE 403 THAT THREW AWAY A SESSION THAT WAS FINE.
 *
 * A dead membership is a dead session (release-readiness, 2026-08-10): a valid
 * token whose subject has no active `tenant_member` row 403s on every route
 * forever, and the UI used to stay "logged in" rendering a wall of red reads.
 * So the interceptor reads that one sentence as "sign out".
 *
 * It was written before anybody belonged to no organisation ON PURPOSE. A
 * platform operator does (0093 T6/T7) — `/api/me` runs on
 * `authenticateSubject` precisely so the one person who lets the others in can
 * hold a session without a tenant — and that sentence is what EVERY
 * tenant-scoped route answers them. Reported from the OTA instance on
 * 2026-08-31, by the operator who had just appointed himself:
 *
 *     "I see the full menu, and if I click on any menu items, I switch back
 *      to login and eventually back to the message on me lacking being part
 *      of an organisation."
 *
 * Two defects, one symptom. `Layout` no longer OFFERS those screens (its own
 * test covers that); this is the other half — reaching one by typed URL must
 * cost a sentence, not the session.
 */
describe('the membership 403, and who it is really about', () => {
  /** An adapter that answers whatever the API would have. */
  const answering = (status: number, data: unknown): AxiosAdapter =>
    (config) =>
      Promise.reject(
        Object.assign(new Error('refused'), {
          isAxiosError: true,
          config,
          response: { status, data, config, headers: {}, statusText: '' },
        }),
      );

  /** The membership gate's refusal, as the API answers it (workplan 0182 T3). */
  const MEMBERSHIP_403 = {
    status: 403,
    body: { error: 'not_a_member', message: 'No active membership for this tenant' },
  };

  let original: AxiosAdapter | undefined;

  beforeEach(() => {
    localStorage.clear();
    useAuthStore.getState().logout();
    original = apiClient.defaults.adapter as AxiosAdapter | undefined;
    Object.defineProperty(globalThis, 'location', {
      value: { href: '', replace: vi.fn() },
      writable: true,
      configurable: true,
    });
  });

  const signedInAs = (operator: boolean) =>
    useAuthStore
      .getState()
      .login({ id: 'u1', email: 'u@x.io', name: 'U', role: 'member' }, '', operator, 0);

  const ask = async (status: number, body: unknown) => {
    apiClient.defaults.adapter = answering(status, body);
    try {
      await apiClient.get('/anything');
    } catch {
      /* the refusal is the point */
    } finally {
      apiClient.defaults.adapter = original;
    }
    return useAuthStore.getState();
  };

  it('signs out an ordinary member whose membership is gone', () => {
    // The behaviour that must NOT be lost: this is what the rule is for.
    signedInAs(false);
    return ask(MEMBERSHIP_403.status, MEMBERSHIP_403.body).then((state) => {
      expect(state.isAuthenticated).toBe(false);
    });
  });

  it('knows the refusal by its code, not its words: a reworded sentence still signs out', async () => {
    // The web compared the sentence, character for character, and a reword
    // on the API's side left a dead session "logged in" (0182 §2.4). The
    // code is what a program matches.
    signedInAs(false);
    const state = await ask(403, { error: 'not_a_member', message: 'Your membership of this organisation has ended.' });
    expect(state.isAuthenticated).toBe(false);
  });

  it('reads no sentence for it: the old words without the code are a 403 like any other', async () => {
    signedInAs(false);
    const state = await ask(403, { message: 'No active membership for this tenant' });
    expect(state.isAuthenticated).toBe(true);
  });

  /** Somebody invited who belongs nowhere yet, on any page that needs an organisation. */
  const UNANSWERED = {
    error: 'invitation_unanswered',
    message: 'You have an invitation to Acme that has not been answered yet. Accept it and this will work.',
  };
  const browser = () =>
    globalThis as unknown as { location: { href: string; pathname?: string; replace: ReturnType<typeof vi.fn> } };

  /**
   * The four clients the pages of the app read with. A page that asks through
   * one alone would leave somebody on its refusal: *Decisions* and a person's
   * report did.
   */
  const CLIENTS: Record<string, () => Promise<unknown>> = {
    'api.ts': () => apiClient.get('/anything'),
    'operating-service.ts': async () => (await import('./operating-service.ts')).fetchAttention(),
    'address-change-service.ts': async () => (await import('./address-change-service.ts')).fetchAddressChanges(),
    'correspondent-service.ts': async () => (await import('./correspondent-service.ts')).fetchWhoWritesOverview(),
  };
  /** What `client` does with the refusal. The two without a name take their wire from axios when they are made. */
  const refusedBy = async (client: string) => {
    const everyday = axios.defaults.adapter;
    axios.defaults.adapter = answering(403, UNANSWERED);
    apiClient.defaults.adapter = axios.defaults.adapter;
    try {
      await expect(CLIENTS[client]!()).rejects.toThrow();
    } finally {
      axios.defaults.adapter = everyday;
      apiClient.defaults.adapter = original;
    }
    return useAuthStore.getState();
  };

  it.each(Object.keys(CLIENTS))('takes somebody whose invitation waits to the page that has its button, still signed in: %s', async (client) => {
    // Every page that needs an organisation refused them, in a sentence that
    // told them to accept it, and nothing on any of them led there (2026-12-23).
    signedInAs(false);
    const state = await refusedBy(client);
    expect(state.isAuthenticated).toBe(true);
    // In place of the page that refused: *Back* from there would refuse again.
    expect(browser().location.replace.mock.calls).toEqual([['/invitations']]);
    expect(browser().location.href).toBe('');
  });

  it.each(Object.keys(CLIENTS))('and leaves them on it once they are there: %s', async (client) => {
    signedInAs(false);
    browser().location.pathname = '/invitations';
    await refusedBy(client);
    expect(browser().location.replace).not.toHaveBeenCalled();
  });

  it.each(Object.keys(CLIENTS))('but not a platform operator, whose own pages need no organisation: %s', async (client) => {
    signedInAs(true);
    const state = await refusedBy(client);
    expect(state.isAuthenticated).toBe(true);
    expect(browser().location.replace).not.toHaveBeenCalled();
  });

  it('leaves a platform operator signed in — their session was never the problem', async () => {
    signedInAs(true);
    const state = await ask(MEMBERSHIP_403.status, MEMBERSHIP_403.body);
    expect(
      state.isAuthenticated,
      'a platform operator was signed out by opening a tenant-scoped screen.\n\n' +
        'They belong to no organisation BY DESIGN, so that 403 is what every\n' +
        'such route answers them — it means "that screen is not yours", never\n' +
        '"your session died". Signing them out makes the one person who can\n' +
        'answer the access queue unable to stay anywhere in the product.',
    ).toBe(true);
  });

  it('still signs anybody out on a 401, operator or not', async () => {
    // The revoked-operator case: `operator` here is a hint from the last
    // /api/me and grants nothing, so what actually ends their session is the
    // token being refused — which is a 401, and untouched by any of this.
    signedInAs(true);
    const state = await ask(401, { message: 'Unauthorized' });
    expect(state.isAuthenticated).toBe(false);
  });

  it('leaves a role refusal to the screen that knows how to say it', async () => {
    // A different 403 — a member opening Billing — never signed anybody out
    // and still must not, for either kind of caller.
    signedInAs(false);
    const state = await ask(403, { error: 'not_permitted', message: 'Insufficient permissions' });
    expect(state.isAuthenticated).toBe(true);
  });
});
