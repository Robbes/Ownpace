// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * The text-request error path (0038 T7).
 *
 * The two markdown fetches use `responseType: 'text'`, so axios hands JSON
 * ERROR bodies over as unparsed strings — which meant the server's
 * carefully-written refusal sentences could NEVER reach a screen in
 * production: the components probe `.message`/`.reason` on an object that
 * was actually a string. The old component tests passed only because they
 * mocked an already-parsed rejection. This test rejects with the shape axios
 * ACTUALLY delivers — a string body — and pins that the service re-throws
 * with the body parsed, so the downstream probes work.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const { getMock, postMock } = vi.hoisted(() => ({ getMock: vi.fn(), postMock: vi.fn() }));

vi.mock('axios', async (importOriginal) => {
  const actual = await importOriginal<typeof import('axios')>();
  return {
    ...actual,
    default: {
      ...actual.default,
      create: () => ({
        get: getMock,
        post: postMock,
        put: vi.fn(),
        delete: vi.fn(),
        interceptors: {
          request: { use: vi.fn() },
          response: { use: vi.fn() },
        },
      }),
    },
  };
});

import {
  DecisionRefusedError,
  acceptFailures,
  decideFailureGroup,
  fetchGroupRunbook,
  fetchPermissionReport,
  keepDeletion,
  requestFinalPass,
  rescanSharing,
} from './operating-service.ts';

/** An axios rejection as `responseType: 'text'` actually delivers it: the
 *  JSON error body is an UNPARSED STRING. `isAxiosError: true` is the flag
 *  axios.isAxiosError checks. */
const textRejection = (body: string, status = 501) => ({
  isAxiosError: true,
  message: `Request failed with status code ${status}`,
  response: { status, data: body },
});

beforeEach(() => {
  getMock.mockReset();
});

describe('fetchPermissionReport asks in the reader\'s language (workplan 0144)', () => {
  it.each(['en', 'nl'] as const)('passes lang=%s beside the migration', async (lang) => {
    getMock.mockResolvedValue({ data: '# report' });

    await fetchPermissionReport('acme mail', lang);

    expect(getMock).toHaveBeenCalledWith(
      `/permissions/report?mappingId=acme%20mail&lang=${lang}`,
      expect.objectContaining({ responseType: 'text' }),
    );
  });
});

/**
 * A READING OF THE SHARING MAY TAKE MINUTES (workplan 0055 T6): a large Dropbox
 * is walked whole while the page waits, and every call here is given half a
 * minute unless it says more. Given up on that early, the page said that the
 * request failed while the reading went on, and a second press began it again.
 * As long as the proxy waits, and no longer: after that no answer can come.
 */
describe('a reading of the sharing is waited for', () => {
  const proxyWaitsMs =
    Number(/proxy_read_timeout (\d+)s;/.exec(readFileSync(join(import.meta.dirname, '../../nginx.conf.template'), 'utf8'))?.[1]) * 1000;

  it('by the list and by the report, for as long as the proxy waits', async () => {
    expect(proxyWaitsMs).toBeGreaterThan(30_000);
    postMock.mockResolvedValue({ data: { open: 0, blindSpots: [] } });
    getMock.mockResolvedValue({ data: '# report' });
    await rescanSharing('m1');
    await fetchPermissionReport('m1', 'en');
    expect(postMock.mock.calls.pop()?.[2]).toMatchObject({ timeout: proxyWaitsMs });
    expect(getMock.mock.calls.pop()?.[1]).toMatchObject({ timeout: proxyWaitsMs });
  });
});

describe('fetchPermissionReport parses string error bodies', () => {
  it("re-throws with the server's JSON body PARSED, so .reason probes work", async () => {
    getMock.mockRejectedValue(
      textRejection(
        JSON.stringify({
          error: 'not_recorded',
          reason:
            'This migration does not record which mailbox it reads, so no permission report can be produced.',
        }),
      ),
    );

    const thrown = await fetchPermissionReport('acme-mail', 'en').catch((e: unknown) => e);
    const data = (thrown as { response: { data: { reason?: string } } }).response.data;
    expect(typeof data).toBe('object');
    expect(data.reason).toContain('does not record which mailbox it reads');
  });

  it('keeps a non-JSON body as the string it was', async () => {
    getMock.mockRejectedValue(textRejection('plain text error page', 502));

    const thrown = await fetchPermissionReport('acme-mail', 'en').catch((e: unknown) => e);
    expect((thrown as { response: { data: unknown } }).response.data).toBe(
      'plain text error page',
    );
  });
});

describe('fetchGroupRunbook has the same latent shape, fixed the same way', () => {
  it('parses the string body on rejection', async () => {
    getMock.mockRejectedValue(
      textRejection(JSON.stringify({ error: 'unavailable', message: 'No runbook yet.' })),
    );

    const thrown = await fetchGroupRunbook().catch((e: unknown) => e);
    expect(
      (thrown as { response: { data: { message?: string } } }).response.data.message,
    ).toBe('No runbook yet.');
  });
});

/**
 * THE FIELDS A GROUP PRESS ACTUALLY SENDS.
 *
 * The panel's own tests mock this module, so a field dropped HERE is invisible
 * to them: the panel would be proved to ask for a category that never leaves
 * the browser, the server would see a domain-only press, and it would change
 * every other category in that domain while the screen showed the group's own
 * count. This is the only place that can catch it.
 */
describe('decideFailureGroup posts the whole match', () => {
  beforeEach(() => {
    postMock.mockReset();
    postMock.mockResolvedValue({ data: { status: 'ok', action: 'retry', matched: 2, effect: 'x' } });
  });

  it('carries the category, the kind and the needle', async () => {
    await decideFailureGroup('m-1', 'retry', {
      domain: 'contact',
      category: 'target_refused',
      errorContains: 'TypeError',
    });

    expect(postMock).toHaveBeenCalledWith(expect.stringContaining('m-1'), {
      action: 'retry',
      domain: 'contact',
      category: 'target_refused',
      errorContains: 'TypeError',
    });
  });

  it('sends only what the match actually narrows on', async () => {
    // An absent field must not become a present empty one: the route reads an
    // empty `errorContains` as "set but blank" when deciding whether the press
    // narrows at all.
    await decideFailureGroup('m-1', 'accept', { category: 'source_refused' });

    expect(postMock).toHaveBeenCalledWith(expect.stringContaining('m-1'), {
      action: 'accept',
      category: 'source_refused',
    });
  });
});

/**
 * A whole list answered with one press (workplan 0164 T6). The page tests give this module a stand-in, so here is what leaves the browser.
 */
describe('acceptFailures answers for every row in as few requests as hold them', () => {
  const key = (n: number): string => n.toString(16).padStart(64, '0');
  const many = Array.from({ length: 1_201 }, (_, n) => key(n));
  beforeEach(() => {
    postMock.mockReset();
  });

  it('sends the keys in pieces, one after the other, and tells of each', async () => {
    let under = 0;
    postMock.mockImplementation(async () => {
      under += 1;
      expect(under, 'the next one waits for the answer before').toBe(1);
      await Promise.resolve();
      under -= 1;
      return { data: { status: 'ok', action: 'accept', matched: 1, match: {}, effect: 'x' } };
    });
    const pieces: number[] = [];
    await acceptFailures('m-1', many, (piece) => pieces.push(piece.length));
    expect(pieces).toEqual([500, 500, 201]);
    expect(postMock.mock.calls.map(([path]) => path)).toEqual(Array(3).fill(expect.stringMatching(/m-1\/failures$/)));
    expect(postMock.mock.calls.flatMap(([, body]) => (body as { naturalKeyHashes: string[] }).naturalKeyHashes)).toEqual(many);
    expect(postMock.mock.calls.every(([, body]) => (body as { action: string }).action === 'accept')).toBe(true);
  });

  it('stops at the first that does not get through, with its reason', async () => {
    postMock.mockResolvedValueOnce({ data: { status: 'ok' } }).mockRejectedValueOnce({ response: { status: 429, data: { error: 'rate_limited', message: 'Wait a moment.' } } });
    const pieces: number[] = [];
    await expect(acceptFailures('m-1', many, (piece) => pieces.push(piece.length))).rejects.toThrow('Wait a moment.');
    expect([pieces, postMock.mock.calls.length]).toEqual([[500], 2]);
  });
});

/**
 * The pass before the switch says it is that pass (workplan 0157 T2).
 *
 * On Free, outside the alpha, *Sync now* inside the day is refused at the
 * tier's pace; the final pass that Finish asks for never is. The server can
 * only tell the two apart by `final`, and Finish's own tests mock this module,
 * so this is the one place that sees the field leave the browser.
 */
describe('requestFinalPass on managed asks for the final pass', () => {
  beforeEach(() => {
    postMock.mockReset();
    postMock.mockResolvedValue({ data: { status: 'queued' } });
  });

  it('posts a delta sync marked final, and says it was queued', async () => {
    expect(await requestFinalPass('m-1')).toBe('queued');
    expect(postMock).toHaveBeenCalledWith(expect.stringMatching(/m-1\/sync$/), { type: 'delta', final: true });
  });
});

/**
 * A REFUSAL'S WORDS, IN BOTH EDITIONS' SHAPE (workplan 0182 T3, T4).
 *
 * Both editions answer a refusal of these routes as `{ error, message }`, with
 * `messageNl` where they have the Dutch: the managed API since 0182 T3, the
 * appliance since T4. One reader takes it, the sentence first, so a refusal is
 * never shown as its bare code.
 */
// The words themselves are `refusal-words.unit.test.ts`'s.
describe('a refusal on these routes, in its words', () => {
  it('throws a refused press as DecisionRefusedError, its message the sentence', async () => {
    postMock.mockReset();
    postMock.mockRejectedValue({
      response: { status: 404, data: { error: 'deletion_not_found', message: 'No confirmed, open disappearance under that natural key.' } },
    });

    const thrown = await keepDeletion('m-1', 'h-1').catch((e: unknown) => e);

    expect(thrown).toBeInstanceOf(DecisionRefusedError);
    expect((thrown as DecisionRefusedError).message).toBe('No confirmed, open disappearance under that natural key.');
    expect((thrown as DecisionRefusedError).httpStatus).toBe(404);
  });
});
