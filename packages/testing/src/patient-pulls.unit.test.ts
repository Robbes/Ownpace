// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * THE INTEGRATION TESTS ASK FOR AN IMAGE AGAIN (workplan 0163 T14, 2026-12-24).
 *
 * `patient-pulls.ts` says why. Here its rules, one by one, on a stand-in for
 * the part of Testcontainers that fetches; and then the harness's own start
 * (`startTestEnvironment`) with the library itself, against a small server that
 * answers as Docker does and refuses the first image the way Docker Hub did.
 * That second half is what notices a later Testcontainers that fetches some
 * other way, or a start that asks for an image before it has patience.
 *
 * No wait is waited out: `node:timers/promises` is a stand-in that writes down
 * what it was asked for.
 */

import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ImageName, Network } from 'testcontainers';
import { HELPER_IMAGE, WAITS_S, answerOf, fetchPatiently } from './patient-pulls.ts';
import { startTestEnvironment } from './testcontainers-setup.ts';

const waited = vi.hoisted(() => [] as number[]);
vi.mock('node:timers/promises', async (importOriginal) => ({
  ...(await importOriginal<typeof import('node:timers/promises')>()),
  setTimeout: async (ms: number) => {
    waited.push(ms);
  },
}));

/** What Docker said on 24 December 2026, its page cut to a few lines. */
const BLOCKED =
  '(HTTP code 500) server error - Head "https://registry-1.docker.io/v2/testcontainers/ryuk/manifests/0.14.0": denied: ' +
  '<!DOCTYPE html><html lang="en-US"><head><title>Just a moment...</title>\n<meta http-equiv="refresh" content="360"></head></html>';

const said: string[] = [];
beforeEach(() => {
  waited.length = 0;
  said.length = 0;
  for (const door of ['log', 'warn'] as const) vi.spyOn(console, door).mockImplementation((line: unknown) => void said.push(String(line)));
});
afterEach(() => vi.restoreAllMocks());

/** An answer of Docker's with its status, as the library throws it. */
const refusal = (statusCode: number, message: string) => Object.assign(new Error(message), { statusCode });

describe('an image that could not be had this minute', () => {
  const NAME = ImageName.fromString('postgres:18.7-alpine3.24');

  /** Fetches that end as `answers` say, one after the other: an error, or whether the image is there afterwards. */
  function registry(...answers: Array<Error | boolean>) {
    const asked: Array<{ name: string; opts: unknown }> = [];
    let there = false;
    const images = {
      pull: async (name: ImageName, opts?: unknown) => {
        asked.push({ name: name.string, opts });
        const answer = answers[asked.length - 1];
        if (answer instanceof Error) throw answer;
        there = answer === true;
      },
      exists: async () => there,
    };
    fetchPatiently(images as unknown as Parameters<typeof fetchPatiently>[0]);
    return { images, asked };
  }

  it('is asked for again, with what the first request asked', async () => {
    const { images, asked } = registry(refusal(500, BLOCKED), true);
    await images.pull(NAME, { force: true, platform: 'linux/arm64' });
    expect(asked).toEqual([
      { name: 'postgres:18.7-alpine3.24', opts: { force: true, platform: 'linux/arm64' } },
      { name: 'postgres:18.7-alpine3.24', opts: { force: true, platform: 'linux/arm64' } },
    ]);
    expect(waited).toEqual([5000]);
  });

  it('is had at the first request without a word or a wait', async () => {
    const { images, asked } = registry(true);
    await images.pull(NAME);
    expect(asked).toHaveLength(1);
    expect(waited).toEqual([]);
    expect(said).toEqual([]);
  });

  it('is asked for five times, with longer waits, and then the run is told that no test ran', async () => {
    const { images, asked } = registry(...Array.from({ length: 9 }, () => refusal(500, BLOCKED)));
    await expect(images.pull(NAME)).rejects.toThrow(
      'postgres:18.7-alpine3.24 could not be fetched in 5 attempts. This is not a test failure: no test ran. ' +
        'Docker\'s last answer: (HTTP code 500) server error - Head "https://registry-1.docker.io/v2/testcontainers/ryuk/manifests/0.14.0": denied: a web page',
    );
    expect(asked).toHaveLength(5);
    expect(waited).toEqual([5_000, 15_000, 45_000, 135_000]);
    expect(waited).toEqual(WAITS_S.map((s) => s * 1000));
  });

  it('is asked for again when the fetch ended and the image is not there', async () => {
    const { images, asked } = registry(false, true);
    await images.pull(NAME);
    expect(asked).toHaveLength(2);
    expect(said[0]).toContain('the fetch ended, and the image is not there');
  });

  it('is refused at once when it does not exist, in Docker’s own words', async () => {
    const wrongDigest = refusal(404, 'manifest for postgres:18.7-alpine3.24 not found: manifest unknown');
    const { images, asked } = registry(wrongDigest, true);
    await expect(images.pull(NAME)).rejects.toBe(wrongDigest);
    expect(asked).toHaveLength(1);
    expect(waited).toEqual([]);
  });

  it('says which image, which attempt and what Docker answered, and never the page', async () => {
    const { images } = registry(refusal(500, BLOCKED), true);
    await images.pull(NAME);
    expect(said).toEqual([
      '[Testcontainers] postgres:18.7-alpine3.24: attempt 1 of 5 failed, the next in 5 s. Docker\'s answer: (HTTP code 500) ' +
        'server error - Head "https://registry-1.docker.io/v2/testcontainers/ryuk/manifests/0.14.0": denied: a web page',
      '[Testcontainers] postgres:18.7-alpine3.24: fetched, on attempt 2.',
    ]);
  });

  it('keeps an answer to one line of a length somebody reads', () => {
    expect(answerOf('nothing\nthere')).toBe('nothing there');
    expect(answerOf(new Error('<html><body>no</body></html>'))).toBe('a web page');
    expect(answerOf(new Error('x'.repeat(5000)))).toHaveLength(301);
  });
});

describe('the start of the tests, with Testcontainers itself and a stand-in for Docker', () => {
  /** What was asked of it for an image, and how it answers the requests for one, in order. */
  const asked: string[] = [];
  const answers: Array<'blocked' | 'breaks off' | 'there'> = [];
  const images = new Set<string>();
  let docker: Server;

  beforeAll(async () => {
    docker = createServer((req, res) => {
      const url = new URL(req.url ?? '/', 'http://docker');
      const json = (status: number, body: unknown) => {
        res.writeHead(status, { 'content-type': 'application/json' });
        res.end(JSON.stringify(body));
      };
      if (url.pathname === '/info') return json(200, { ServerVersion: '28.0.4', OperatingSystem: 'a stand-in', OSType: 'linux', Architecture: 'x86_64', NCPU: 1, MemTotal: 1 });
      if (url.pathname === '/containers/json') return json(200, []);
      const looked = /^\/images\/(.+)\/json$/.exec(decodeURIComponent(url.pathname))?.[1];
      if (looked) return images.has(looked) ? json(200, { Id: 'sha256:0' }) : json(404, { message: `No such image: ${looked}` });
      if (req.method === 'POST' && url.pathname === '/images/create') {
        const [repository, tag] = [url.searchParams.get('fromImage') ?? '', url.searchParams.get('tag') ?? ''];
        const image = `${repository}${tag.startsWith('sha256:') ? '@' : ':'}${tag}`;
        asked.push(image);
        const answer = answers.shift();
        if (answer === 'blocked') return json(500, { message: 'Head "https://registry-1.docker.io/v2/": denied: <!DOCTYPE html><html><title>Just a moment...</title></html>' });
        if (answer === 'there') images.add(image);
        return json(200, answer === 'there' ? { status: 'Download complete' } : { error: 'unexpected EOF' });
      }
      // Far enough: what is asked for here is asked for before any container is made.
      return json(500, { message: `the stand-in answers no ${req.method} ${url.pathname}` });
    });
    await new Promise<void>((ready) => docker.listen(0, '127.0.0.1', ready));
    vi.stubEnv('DOCKER_HOST', `tcp://127.0.0.1:${(docker.address() as AddressInfo).port}`);
    vi.stubEnv('RYUK_CONTAINER_IMAGE', '');
  });
  afterAll(async () => {
    vi.unstubAllEnvs();
    await new Promise((closed) => docker.close(closed));
  });

  it('the helper we name is the one the installed library would start', async () => {
    answers.push('there');
    await expect(new Network().start()).rejects.toThrow('the stand-in answers no POST /containers/create');
    expect(HELPER_IMAGE).toMatch(/^testcontainers\/ryuk:\d+\.\d+\.\d+@sha256:[0-9a-f]{64}$/);
    expect(
      asked,
      'the installed Testcontainers starts another helper than HELPER_IMAGE names: give HELPER_IMAGE that tag, with the ' +
        'digest hub.docker.com/v2/repositories/testcontainers/ryuk/tags/<tag> gives for it',
    ).toEqual([HELPER_IMAGE.replace(/@sha256:[0-9a-f]{64}$/, '')]);
  });

  it('asks again for the first image of all, by its digest, after a refusal and after a fetch that broke off', async () => {
    asked.length = 0;
    answers.push('blocked', 'breaks off', 'there');
    await expect(startTestEnvironment(true, true)).rejects.toThrow('the stand-in answers no POST /containers/create');
    expect(asked).toEqual([HELPER_IMAGE, HELPER_IMAGE, HELPER_IMAGE]);
    expect(waited).toEqual([5_000, 15_000]);
  });
});
