// Copyright 2026 The Ownpace authors (Apache-2.0)
/** Which failed first copies may stand there after all: `a-write-nobody-heard-of.ts` (workplan 0149 T8). */
import { describe, expect, it } from 'vitest';
import { mayHaveLanded } from './a-write-nobody-heard-of.ts';
import { fileContentHash } from './hash.ts';

const failed = (lastError?: string, contentHash = 'what it says') => ({ status: 'failed' as const, contentHash, ...(lastError !== undefined ? { lastError } : {}) });

describe('a copy that may stand there after all', () => {
  it.each([
    'MOVE failed for film.mp4 (assembling 4 pieces, Nextcloud chunked upload) with status 504: Gateway Time-out',
    'PUT failed for a/b.txt with status 502: Bad Gateway',
    'PUT failed for a/b.txt with status 500: Internal Server Error',
    'PUT failed for a/b.txt with status 524: a timeout occurred',
    'fetch failed',
    'fetch failed: read ECONNRESET',
    'write EPIPE',
    'other side closed',
    'The operation was aborted due to timeout',
    'connect ETIMEDOUT',
  ])('failed with %s', (words) => {
    expect(mayHaveLanded(failed(words))).toBe(true);
  });

  it.each([
    'PUT failed for a/b.txt with status 403: Forbidden',
    'PUT failed for a/b.txt with status 412: Precondition Failed',
    'PUT failed for a/b.txt with status 413: Request Entity Too Large',
    'PUT failed for a/b.txt with status 507: Insufficient Storage',
    'PUT failed for a/b.txt with status 501: Not Implemented',
    'No content for a/b.txt',
  ])('and not one that was refused: %s', (words) => {
    expect(mayHaveLanded(failed(words))).toBe(false);
  });

  it('nor a row that failed with no word of why, that did not fail, or that is not there', () => {
    expect(mayHaveLanded(failed())).toBe(false);
    expect(mayHaveLanded({ status: 'copied', lastError: 'fetch failed', contentHash: 'what it says' })).toBe(false);
    expect(mayHaveLanded(undefined)).toBe(false);
  });

  it('nor one that was never read from the old account, whose connection broke with the same words', () => {
    expect(mayHaveLanded(failed('fetch failed', ''))).toBe(false);
  });

  it('and of a large file, which goes through while it is read, only when the new account answered so itself', () => {
    const large = (words: string) => failed(words, fileContentHash(new Uint8Array(0)));
    expect(mayHaveLanded(large('MOVE failed for film.mp4 (assembling 4 pieces, Nextcloud chunked upload) with status 504: Gateway Time-out'))).toBe(true);
    expect(mayHaveLanded(large('PUT failed for film.mp4 with status 502: Bad Gateway'))).toBe(true);
    expect(mayHaveLanded(large('PUT failed for film.mp4 with status 403: Forbidden')), 'refused').toBe(false);
    // Either of the two can have said these.
    for (const words of ['fetch failed', 'read ECONNRESET', 'The download of film.mp4 failed with status 502']) expect(mayHaveLanded(large(words)), words).toBe(false);
  });
});
