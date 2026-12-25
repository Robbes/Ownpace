// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * THE LIMITS, SAID BEFORE THEY ARE MET (2026-12-23).
 *
 * A file larger than this service copies was named as a failure, a migration
 * past the organisation's cap as a refusal, and one waiting its turn not at
 * all: *Review and start* told a person none of it. `GET /api/limits` answers
 * the numbers for that page to say.
 *
 * What these hold: each number is the one the code enforces, read through the
 * function that enforces it, so the answer moves with the deployment's own
 * setting; a setting that is no number is a fault with a reference, never the
 * default said as if it held; and the answer is for somebody signed in.
 *
 * NO DATABASE: here nobody has an organisation, and the numbers are the
 * deployment's. One of the three is an organisation's own where an operator
 * gave it room (2026-12-25): that is held where the create door is, on a
 * database, in `migrations/a-migration-past-the-cap.unit.test.ts`.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import express from 'express';
import request from 'supertest';
import type { ServiceLimits } from '@openmig/shared';
import { DEFAULT_LARGEST_FILE_MB, largestFileBytesFromEnv } from '@openmig/orchestration/largest-file-setting';
import { DEFAULT_MAX_PASSES_PER_ORGANISATION } from '@openmig/orchestration/pass-caps';
import { DEFAULT_MAX_MIGRATIONS_PER_ORGANISATION } from './migrations/migration-cap.ts';

let signedIn = true;
vi.mock('../middleware/auth.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../middleware/auth.ts')>()),
  authenticate: (_req: unknown, res: express.Response, next: () => void) =>
    signedIn ? next() : void res.status(401).json({ error: 'not_signed_in', message: 'Sign in first.' }),
}));

const { default: limitRoutes } = await import('./limits.ts');
const app = express();
app.use('/api/limits', limitRoutes);

const SETTINGS = ['LARGEST_FILE_MB', 'MAX_MIGRATIONS_PER_ORGANISATION', 'MAX_PASSES_PER_ORGANISATION'] as const;
const before = Object.fromEntries(SETTINGS.map((k) => [k, process.env[k]]));
beforeEach(() => {
  signedIn = true;
  for (const k of SETTINGS) delete process.env[k];
});
afterEach(() => {
  for (const k of SETTINGS) {
    if (before[k] === undefined) delete process.env[k];
    else process.env[k] = before[k];
  }
});

describe('GET /api/limits', () => {
  it('says the numbers that hold when nothing is set', async () => {
    const res = await request(app).get('/api/limits');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      largestFileBytes: DEFAULT_LARGEST_FILE_MB * 1024 * 1024,
      unfinishedMigrations: DEFAULT_MAX_MIGRATIONS_PER_ORGANISATION,
      copiedAtOnce: DEFAULT_MAX_PASSES_PER_ORGANISATION,
    } satisfies ServiceLimits);
  });

  it('follows the deployment’s own settings, on the same app the last case asked', async () => {
    process.env.LARGEST_FILE_MB = '2048';
    process.env.MAX_MIGRATIONS_PER_ORGANISATION = '30';
    process.env.MAX_PASSES_PER_ORGANISATION = '4';
    const res = await request(app).get('/api/limits');
    expect(res.body).toEqual({
      largestFileBytes: largestFileBytesFromEnv('2048'),
      unfinishedMigrations: 30,
      copiedAtOnce: 4,
    });
  });

  it.each(SETTINGS)('a %s that is no number is a fault, and no limit is made up', async (name) => {
    process.env[name] = 'ten';
    const res = await request(app).get('/api/limits');
    expect(res.status).toBe(500);
    expect(res.body.error).toBe('limits_failed');
    expect(res.body).not.toHaveProperty('largestFileBytes');
    // The setting is the operator's to fix: its name goes to the log, not to a person.
    expect(res.body.message).not.toContain(name);
  });

  it('is for somebody signed in', async () => {
    signedIn = false;
    expect((await request(app).get('/api/limits')).status).toBe(401);
  });
});
