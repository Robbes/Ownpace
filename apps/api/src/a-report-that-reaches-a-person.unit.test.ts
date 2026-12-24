// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A PROBLEM REPORT THAT REACHES A PERSON (workplan 0130 T1, T2).
 *
 * A signed-in customer's report becomes a ticket on the owner's own Zammad,
 * with the page they were on (never a link secret), the error's category and
 * reference, and a screenshot if they add one; the owner's reply reaches them
 * by email. Driven through the real route with Zammad faked at `fetch`.
 *
 * The ticket also names the build that answered, from `buildIdentity()`, as
 * the page's build stamp writes it (workplan 0146 T2).
 *
 * And the body is read last (2026-09-28): sign-in, the helpdesk, the reply
 * address and the hour's five are decided before a byte of up to 8 MB is
 * parsed, and a body too large, not JSON, or in a charset or encoding the
 * parser does not read is answered 413, 400 or 415 in JSON, never the API's
 * 500 "fault on our side"
 * (`scripts/a-screenshot-the-front-door-lets-through.unit.test.ts`). The
 * largest report the form sends, a screenshot of the most it allows and a
 * description as long, is taken whole.
 */

import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import express from 'express';
import request from 'supertest';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setAppEventSink, type AppEvent } from '@openmig/shared';
import { buildIdentity } from '@openmig/core';
import {
  MAX_DESCRIPTION,
  MAX_SCREENSHOT_BYTES,
  PROBLEM_REPORT_BODY_LIMIT,
  imageTypeOf,
  isRefusal,
  parseProblemReport,
  ticketFor,
  type ProblemReport,
} from './problem-report.ts';
import { createZammadTicket, zammadConfigFrom, ZammadMisconfigured, ZammadRefused } from './services/zammad.ts';
import { createKnockLimiter } from './knock-limit.ts';
import { serverFault } from './server-fault.ts';

const TENANT = '0e260000-e29b-41d4-a716-446655440001';

vi.mock('./middleware/auth.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./middleware/auth.ts')>();
  return {
    ...actual,
    // Signed in as the header says, or with no address when it says none, or
    // not signed in at all, answered 401 as the real one answers it.
    authenticate: (
      req: Record<string, unknown> & { headers: Record<string, string> },
      res: { status: (code: number) => { json: (body: unknown) => void } },
      next: () => void,
    ) => {
      if (req.headers['x-test-user'] === 'none') {
        res.status(401).json({ error: 'Unauthorized', message: 'Missing or invalid Authorization header' });
        return;
      }
      req.userId = req.headers['x-test-user'] ?? 'user-1';
      const email = req.headers['x-test-email'];
      if (email !== 'none') req.userEmail = email ?? 'someone@example.invalid';
      req.tenantId = TENANT;
      next();
    },
    // The subject-only door, for the routes that ask about the service and not
    // about an organisation: signed in, and deliberately NO tenant.
    authenticateSubject: (
      req: Record<string, unknown> & { headers: Record<string, string> },
      res: { status: (code: number) => { json: (body: unknown) => void } },
      next: () => void,
    ) => {
      if (req.headers['x-test-user'] === 'none') {
        res.status(401).json({ error: 'Unauthorized', message: 'Missing or invalid Authorization header' });
        return;
      }
      req.userId = req.headers['x-test-user'] ?? 'user-1';
      const email = req.headers['x-test-email'];
      if (email !== 'none') req.userEmail = email ?? 'someone@example.invalid';
      next();
    },
  };
});

const { problemReportRoutes } = await import('./routes/problem-reports.ts');

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
const CONFIGURED = { ZAMMAD_URL: 'https://help.example.invalid/', ZAMMAD_TOKEN: 'test-token-not-real' };

function zammad(answer: { status?: number; number?: unknown } = {}) {
  const calls: Array<{ url: string; init: RequestInit }> = [];
  const fetchImpl = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    const status = answer.status ?? 201;
    return {
      ok: status >= 200 && status < 300,
      status,
      json: async () => ({ id: 7, number: answer.number ?? '31001' }),
    };
  }) as unknown as typeof fetch;
  return { calls, fetchImpl };
}

/** An organisation with nothing closed, no hold, and the scheduler running. */
const quietRecords = async () => ({
  organisation: { status: 'active', closedAt: null, purgeAfter: null },
  organisationHold: { on: false, since: null },
  hold: { on: false, since: null },
  scheduler: 'running' as const,
});

function app(deps: Parameters<typeof problemReportRoutes>[0]) {
  const a = express();
  // The facts from the records, as a quiet service reads them: this file is
  // about where a report goes; `a-report-that-says-what-it-sends` reads the
  // real ones, on PGlite as `app_user`.
  a.use('/api/problem-reports', problemReportRoutes({ readFacts: quietRecords, ...deps }));
  // The API's own last word on an error, as `index.ts` mounts it.
  a.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    serverFault(res, 'unhandled', 'handling this request', err);
  });
  return a;
}

/** A commit as the API image stamps it (`GIT_SHA`), and the seven characters the page shows. */
const COMMIT = 'a1b2c3d4e5f60718293a4b5c6d7e8f9012345678';
const SHORT = 'a1b2c3d';

/** The root package.json, which `buildIdentity()` reads when nothing stamped a version. */
const ROOT_VERSION = (
  JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'package.json'), 'utf8')) as {
    version: string;
  }
).version;

beforeEach(() => {
  // Every case starts from a build the way a checkout is: no version stamped,
  // so the root package.json's, and the commit the image would stamp.
  vi.stubEnv('OPENMIG_VERSION', '');
  vi.stubEnv('OPENMIG_COMMIT', COMMIT);
});

afterEach(() => {
  setAppEventSink(undefined);
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe('what a report may carry', () => {
  const ok = (body: Record<string, unknown>) => {
    const parsed = parseProblemReport({ description: 'The Moves screen is empty', page: '/moves', ...body });
    if (isRefusal(parsed)) throw new Error(`refused: ${parsed.field}`);
    return parsed;
  };

  it('keeps what the person wrote, trimmed', () => {
    expect(ok({ description: '  It stopped.  ' }).description).toBe('It stopped.');
  });

  it('refuses an empty or overlong description', () => {
    expect(parseProblemReport({ description: '   ', page: '/' })).toMatchObject({ field: 'description' });
    expect(parseProblemReport({ description: 'x'.repeat(5001), page: '/' })).toMatchObject({ field: 'description' });
  });

  it('records the page without a link secret or a query, however the browser sent it', () => {
    expect(ok({ page: '/grant/abc.secretpart/google' }).page).toBe('/grant/:link/google');
    expect(ok({ page: '/mappings/1?code=4/0AbCd&state=x' }).page).toBe('/mappings/1?...');
  });

  it('refuses a page that is not a path on this site', () => {
    expect(parseProblemReport({ description: 'x', page: 'https://elsewhere.invalid/' })).toMatchObject({ field: 'page' });
  });

  it('takes a reference and a category only in their own shapes', () => {
    expect(ok({ reference: '0a1b2c3d', category: 'unknown' })).toMatchObject({ reference: '0a1b2c3d', category: 'unknown' });
    expect(parseProblemReport({ description: 'x', page: '/', reference: 'my ref' })).toMatchObject({ field: 'reference' });
    expect(parseProblemReport({ description: 'x', page: '/', category: 'it broke' })).toMatchObject({ field: 'category' });
  });

  it('takes a PNG or a JPEG screenshot, known by its first bytes', () => {
    expect(imageTypeOf(PNG)).toBe('image/png');
    expect(imageTypeOf(JPEG)).toBe('image/jpeg');
    expect(ok({ screenshot: { data: PNG.toString('base64') } }).screenshot?.type).toBe('image/png');
  });

  it('refuses a file that only claims to be a picture, and one over 5 MB', () => {
    const text = Buffer.from('not a picture at all').toString('base64');
    expect(parseProblemReport({ description: 'x', page: '/', screenshot: { data: text, type: 'image/png' } })).toMatchObject({
      field: 'screenshot',
      status: 400,
    });
    const big = Buffer.concat([PNG, Buffer.alloc(MAX_SCREENSHOT_BYTES)]).toString('base64');
    expect(parseProblemReport({ description: 'x', page: '/', screenshot: { data: big } })).toMatchObject({
      field: 'screenshot',
      status: 413,
    });
  });
});

describe('the ticket it becomes', () => {
  const report: ProblemReport = {
    description: 'The Moves screen is empty\nafter the last pass',
    page: '/moves',
    reference: '0a1b2c3d',
    category: 'unknown',
    screenshot: { type: 'image/jpeg', data: JPEG.toString('base64') },
  };

  it("is the reporter's own, so the owner's reply reaches them by email", () => {
    const ticket = ticketFor(report, { email: 'someone@example.invalid', tenantId: TENANT }, 'Users');
    expect(ticket.customer_id).toBe('guess:someone@example.invalid');
    expect(ticket.group).toBe('Users');
  });

  it('is plain text, titled by the first line, with the facts under what the person wrote', () => {
    const ticket = ticketFor(report, { email: 'someone@example.invalid', tenantId: TENANT }, 'Users');
    expect(ticket.title).toBe('Ownpace: The Moves screen is empty');
    expect(ticket.article.content_type).toBe('text/plain');
    expect(ticket.article.body).toBe(
      'The Moves screen is empty\nafter the last pass\n\n---\n' +
        `Page: /moves\nReference: 0a1b2c3d\nCategory: unknown\nOrganisation: ${TENANT}\n` +
        `Build: v${ROOT_VERSION} · ${SHORT}`,
    );
  });

  // Workplan 0146 T2 (D5). Every managed build since 2026-08-04 has said the
  // same version, and a tester may not read the stamp off the page, so the
  // report says which build it came from: the API's own, as `buildIdentity()`
  // gives it, written the way the page's build stamp writes it.
  it('names the build it came from, as buildIdentity() gives it and the page shows it', () => {
    vi.stubEnv('OPENMIG_VERSION', '9.8.7-test.1');
    expect(buildIdentity()).toEqual({ version: '9.8.7-test.1', commit: COMMIT });
    const ticket = ticketFor(report, { email: 'someone@example.invalid', tenantId: TENANT }, 'Users');
    expect(ticket.article.body.split('\n')).toContain(`Build: v9.8.7-test.1 · ${SHORT}`);

    // Nothing stamped: the root package.json's version, which `/version` answers too.
    vi.stubEnv('OPENMIG_VERSION', '');
    expect(buildIdentity().version).toBe(ROOT_VERSION);
    expect(ticketFor(report, { email: 'someone@example.invalid' }, 'Users').article.body).toContain(
      `\nBuild: v${ROOT_VERSION} · ${SHORT}`,
    );
  });

  it('says when the build has no commit, rather than leaving a version that reads as a release', () => {
    vi.stubEnv('OPENMIG_COMMIT', 'unknown');
    expect(buildIdentity().commit).toBe('unknown');
    const ticket = ticketFor(report, { email: 'someone@example.invalid' }, 'Users');
    expect(ticket.article.body.split('\n')).toContain(`Build: v${ROOT_VERSION} · commit unknown`);
  });

  it('carries the screenshot as an attachment of its own type', () => {
    const ticket = ticketFor(report, { email: 'someone@example.invalid' }, 'Users');
    expect(ticket.article.attachments).toEqual([
      { filename: 'screenshot.jpg', data: JPEG.toString('base64'), 'mime-type': 'image/jpeg' },
    ]);
  });
});

describe("the owner's Zammad", () => {
  it('is not set up without an address and a token', () => {
    expect(zammadConfigFrom({})).toBeUndefined();
    expect(zammadConfigFrom({ ZAMMAD_URL: 'https://help.example.invalid' })).toBeUndefined();
  });

  it('is reached over https only, or http on localhost', () => {
    expect(zammadConfigFrom(CONFIGURED)).toEqual({
      url: 'https://help.example.invalid',
      token: 'test-token-not-real',
      group: 'Users',
    });
    expect(() => zammadConfigFrom({ ...CONFIGURED, ZAMMAD_URL: 'http://help.example.invalid' })).toThrow(
      ZammadMisconfigured,
    );
    expect(zammadConfigFrom({ ...CONFIGURED, ZAMMAD_URL: 'http://localhost:8080', ZAMMAD_GROUP: 'Support' })).toMatchObject({
      url: 'http://localhost:8080',
      group: 'Support',
    });
  });

  it('is sent the ticket with the token, and answers its number', async () => {
    const { calls, fetchImpl } = zammad({ number: 31002 });
    const config = zammadConfigFrom(CONFIGURED)!;

    expect(await createZammadTicket(config, { title: 't' }, fetchImpl)).toBe('31002');
    expect(calls[0]!.url).toBe('https://help.example.invalid/api/v1/tickets');
    expect((calls[0]!.init.headers as Record<string, string>).Authorization).toBe('Token token=test-token-not-real');
  });

  it('refuses a ticket Zammad did not make', async () => {
    const { fetchImpl } = zammad({ status: 422 });
    await expect(createZammadTicket(zammadConfigFrom(CONFIGURED)!, {}, fetchImpl)).rejects.toThrow(ZammadRefused);
  });
});

describe('the route', () => {
  let events: AppEvent[];
  beforeEach(() => {
    events = [];
    setAppEventSink({ record: async (e) => void events.push(e) });
  });

  it('offers the form only when Zammad is set up', async () => {
    expect((await request(app({ env: {} })).get('/api/problem-reports/available')).body).toEqual({ available: false });
    expect((await request(app({ env: CONFIGURED })).get('/api/problem-reports/available')).body).toEqual({
      available: true,
    });
  });

  it('refuses to send when it is not, 404: there is nowhere here to send it', async () => {
    const res = await request(app({ env: {} })).post('/api/problem-reports').send({ description: 'x', page: '/' });
    expect(res.status).toBe(404);
    // In the one shape (0182 T3): the code, and its sentence as `message`.
    expect(res.body).toEqual({ error: 'reporting_unavailable', message: 'Reporting a problem is not set up on this service.' });
  });

  it('delivers a report as a ticket, and answers its number and nothing else', async () => {
    const { calls, fetchImpl } = zammad();
    const res = await request(app({ env: CONFIGURED, fetchImpl }))
      .post('/api/problem-reports')
      .send({ description: 'It stopped', page: '/grant/abc.secret', screenshot: { data: PNG.toString('base64') } });

    expect(res.status).toBe(201);
    expect(res.body).toEqual({ ticket: '31001' });
    const sent = JSON.parse(String(calls[0]!.init.body));
    expect(sent.customer_id).toBe('guess:someone@example.invalid');
    expect(sent.article.body).toContain('Page: /grant/:link');
    expect(sent.article.body).toContain(`\nBuild: v${buildIdentity().version} · ${SHORT}`);
    expect(JSON.stringify(sent)).not.toContain('abc.secret');
    expect(JSON.stringify(res.body)).not.toContain('test-token-not-real');
  });

  it('takes a screenshot of several megabytes, which the global parser would refuse', async () => {
    const { fetchImpl } = zammad();
    const three = Buffer.concat([PNG, Buffer.alloc(3 * 1024 * 1024)]).toString('base64');
    const res = await request(app({ env: CONFIGURED, fetchImpl }))
      .post('/api/problem-reports')
      .send({ description: 'x', page: '/', screenshot: { data: three } });
    expect(res.status).toBe(201);
  });

  it('takes the largest report the form sends: a screenshot of the most it allows, and a description as long', async () => {
    const { calls, fetchImpl } = zammad();
    const largest = Buffer.concat([PNG, Buffer.alloc(MAX_SCREENSHOT_BYTES - PNG.length)]).toString('base64');
    // Each character one JSON writes as six bytes, so no description of this
    // length makes a larger body.
    const description = '\u0001'.repeat(MAX_DESCRIPTION - 1) + 'x';
    const body = { description, page: '/', screenshot: { data: largest } };
    // About 7 MB on the wire: what PROBLEM_REPORT_BODY_LIMIT, and every front
    // before it, must let through.
    expect(Buffer.byteLength(JSON.stringify(body))).toBeGreaterThan(7_000_000);
    const res = await request(app({ env: CONFIGURED, fetchImpl }))
      .post('/api/problem-reports')
      .send(body);
    expect(res.status).toBe(201);
    const sent = JSON.parse(String(calls[0]!.init.body));
    expect(sent.article.attachments[0].data).toBe(largest);
  });

  it('says which field is wrong', async () => {
    const res = await request(app({ env: CONFIGURED, fetchImpl: zammad().fetchImpl }))
      .post('/api/problem-reports')
      .send({ description: '', page: '/' });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'invalid_report', message: 'Say what happened.', field: 'description' });
  });

  it('refuses a sign-in with no address, since a reply could not reach it', async () => {
    const res = await request(app({ env: CONFIGURED, fetchImpl: zammad().fetchImpl }))
      .post('/api/problem-reports')
      .set('x-test-email', 'none')
      .send({ description: 'x', page: '/' });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      error: 'no_reply_address',
      message: 'Your sign-in carries no email address, so a reply could not reach you.',
    });
  });

  it('allows five reports an hour per person, and says when to try again', async () => {
    const limiter = createKnockLimiter({ windowMs: 60 * 60 * 1000, max: 5 });
    const a = app({ env: CONFIGURED, fetchImpl: zammad().fetchImpl, limiter });
    for (let i = 0; i < 5; i += 1) {
      expect((await request(a).post('/api/problem-reports').send({ description: 'x', page: '/' })).status).toBe(201);
    }
    const sixth = await request(a).post('/api/problem-reports').send({ description: 'x', page: '/' });
    expect(sixth.status).toBe(429);
    expect(Number(sixth.headers['retry-after'])).toBeGreaterThan(0);
    expect(sixth.body).toEqual({
      error: 'too_many_reports',
      message: 'You have sent several reports in the last hour. Please wait a little before sending another.',
    });
    // Somebody else is not held up by it.
    const other = await request(a).post('/api/problem-reports').set('x-test-user', 'user-2').send({ description: 'x', page: '/' });
    expect(other.status).toBe(201);
  });

  it('says a report was not delivered, with a reference the log page finds', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const res = await request(app({ env: CONFIGURED, fetchImpl: zammad({ status: 500 }).fetchImpl }))
      .post('/api/problem-reports')
      .send({ description: 'x', page: '/' });

    expect(res.status).toBe(502);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ level: 'error', event: 'report.not-delivered', tenantId: TENANT });
    expect(res.body).toEqual({
      error: 'report_not_delivered',
      message:
        'Your report could not be delivered just now. What you wrote is still in the form: ' +
        `try again in a moment. Reference ${events[0]!.reference}.`,
    });
  });
});

describe('the body, read last', () => {
  let events: AppEvent[];
  beforeEach(() => {
    events = [];
    setAppEventSink({ record: async (e) => void events.push(e) });
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  /** Seven megabytes that are not JSON: what the parser would have read and choked on. */
  const NOT_JSON = `{"description":"${'x'.repeat(7 * 1024 * 1024)}`;

  it('asks for sign-in before it reads a byte of the body', async () => {
    const res = await request(app({ env: CONFIGURED, fetchImpl: zammad().fetchImpl }))
      .post('/api/problem-reports')
      .set('x-test-user', 'none')
      .set('content-type', 'application/json')
      .send(NOT_JSON);
    expect(res.status).toBe(401);
    expect(events).toEqual([]);
  });

  it("counts against the hour's five before it reads the body", async () => {
    const limiter = createKnockLimiter({ windowMs: 60 * 60 * 1000, max: 5 });
    for (let i = 0; i < 5; i += 1) limiter.take('user-1');
    const res = await request(app({ env: CONFIGURED, fetchImpl: zammad().fetchImpl, limiter }))
      .post('/api/problem-reports')
      .set('content-type', 'application/json')
      .send(NOT_JSON);
    expect(res.status).toBe(429);
    expect(events).toEqual([]);
  });

  it('answers a body larger than the route takes 413, in JSON the form reads, not a fault on our side', async () => {
    const nine = Buffer.concat([PNG, Buffer.alloc(9 * 1024 * 1024)]).toString('base64');
    const res = await request(app({ env: CONFIGURED, fetchImpl: zammad().fetchImpl }))
      .post('/api/problem-reports')
      .send({ description: 'x', page: '/', screenshot: { data: nine } });
    expect(res.status).toBe(413);
    expect(res.body).toEqual({
      error: 'report_too_large',
      message: `The report is larger than this service takes (${PROBLEM_REPORT_BODY_LIMIT}): choose a smaller screenshot.`,
    });
    expect(events).toEqual([]);
  });

  it('answers a body that is not JSON 400, not a fault on our side', async () => {
    const res = await request(app({ env: CONFIGURED, fetchImpl: zammad().fetchImpl }))
      .post('/api/problem-reports')
      .set('content-type', 'application/json')
      .send('{"description": "x", "page": ');
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'invalid_report', message: 'The report did not arrive as JSON this service reads.' });
    expect(events).toEqual([]);
  });

  // The sender's other refusals, as body-parser raises them: each a 4xx with
  // its own `type`. Until 2026-09-28 these went on to the API's handler, 500.
  const unreadable: ReadonlyArray<readonly [string, string, string, number]> = [
    ['a charset the parser does not read', 'content-type', 'application/json; charset=latin1', 415],
    ['a Content-Encoding the parser does not read', 'content-encoding', 'compress', 415],
  ];

  it.each(unreadable)('answers %s with its own status, not a fault on our side', async (_what, header, value, status) => {
    const res = await request(app({ env: CONFIGURED, fetchImpl: zammad().fetchImpl }))
      .post('/api/problem-reports')
      .set('content-type', 'application/json')
      .set(header, value)
      .send(JSON.stringify({ description: 'x', page: '/' }));
    expect(res.status).toBe(status);
    expect(res.body).toEqual({ error: 'invalid_report', message: 'The report did not arrive as JSON this service reads.' });
    expect(events).toEqual([]);
  });

  // Thrown where the limiter is asked, before the body: a fault in the route's
  // own code, a 5xx the parser raises about itself, and a 4xx that is not the
  // parser's (it has no `type`) are all ours to record, not the sender's.
  const faults: ReadonlyArray<readonly [string, Error]> = [
    ['a plain fault', new Error('the limiter broke')],
    ["a 5xx the parser raises about itself", Object.assign(new Error('stream is not readable'), { status: 500, expose: false, type: 'stream.not.readable' })],
    ["a 4xx that is not the parser's", Object.assign(new Error('forbidden'), { status: 403, expose: true })],
  ];

  it.each(faults)("still sends %s to the API's own handler", async (_what, fault) => {
    const limiter = createKnockLimiter({ windowMs: 60 * 60 * 1000, max: 5 });
    vi.spyOn(limiter, 'take').mockImplementation(() => {
      throw fault;
    });
    const res = await request(app({ env: CONFIGURED, fetchImpl: zammad().fetchImpl, limiter }))
      .post('/api/problem-reports')
      .send({ description: 'x', page: '/' });
    expect(res.status).toBe(500);
    expect(events).toMatchObject([{ event: 'api.unhandled' }]);
  });
});

describe('the API', () => {
  it('mounts the report route before its global JSON parser, whose limit a screenshot exceeds', () => {
    const index = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'index.ts'), 'utf8');
    const route = index.indexOf("app.use('/api/problem-reports'");
    // The global parser, mounted through `readingTheBody` (`unreadable-body.ts`),
    // with its limit written out (EX-06).
    const parser = index.search(/app\.use\((?:readingTheBody\()?express\.json\(\{ limit: API_BODY_LIMIT \}\)/);
    expect(route).toBeGreaterThan(-1);
    expect(parser).toBeGreaterThan(-1);
    expect(route).toBeLessThan(parser);
  });
});
