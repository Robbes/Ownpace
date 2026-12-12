// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A PREVIOUS KEY BOTH PROCESSES HOLD (workplan 0186 T2, §4).
 *
 * During a rotation the rows not yet moved are under the previous key, and
 * both the api and the worker read them: the api in its routes, the worker in
 * every pass. A previous key handed to one and not the other fails every pass
 * that reads such a row in the process without it, which is the 2026-09-08
 * failure again, half a deployment at a time.
 *
 * So `managed.yml` passes `SECRET_ENCRYPTION_KEY_PREVIOUS` to both, as
 * `${SECRET_ENCRYPTION_KEY_PREVIOUS:-}`: empty outside a rotation, never
 * required, and never a default that is a key. Both `.env.example` files name
 * it, so an operator finds it where the current key is.
 */

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (path: string): string => readFileSync(join(ROOT, path), 'utf8');

describe('the previous key is handed to the api and the worker alike', () => {
  const compose = parse(read('deploy/compose/managed.yml')) as {
    services: Record<string, { environment?: Record<string, string> }>;
  };

  it.each(['api', 'worker'])('%s gets SECRET_ENCRYPTION_KEY_PREVIOUS as ${…:-}, beside the current key', (service) => {
    const env = compose.services[service]?.environment ?? {};
    expect(env.SECRET_ENCRYPTION_KEY, `${service} has no current key`).toMatch(/^\$\{SECRET_ENCRYPTION_KEY:[?-]/);
    expect(env.SECRET_ENCRYPTION_KEY_PREVIOUS).toBe('${SECRET_ENCRYPTION_KEY_PREVIOUS:-}');
  });

  it('no other service is handed either key', () => {
    const holders = Object.entries(compose.services)
      .filter(([, s]) => s.environment && Object.keys(s.environment).some((k) => k.startsWith('SECRET_ENCRYPTION_KEY')))
      .map(([name]) => name)
      .sort();
    expect(holders).toEqual(['api', 'worker']);
  });

  it.each(['deploy/compose/managed.env.example', '.env.example'])('%s names it, empty, after the current key', (path) => {
    const text = read(path);
    const current = text.indexOf('\nSECRET_ENCRYPTION_KEY=\n');
    const previous = text.indexOf('\nSECRET_ENCRYPTION_KEY_PREVIOUS=\n');
    expect(current).toBeGreaterThan(-1);
    expect(previous).toBeGreaterThan(current);
  });
});
