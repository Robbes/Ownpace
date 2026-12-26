// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A LIST OF WHO WRITES SWITCHED ON IN ONE HALF ONLY (workplan 0188 §8.7; ADR-0056).
 *
 * The list of who writes to a mailbox sits behind one deployment switch,
 * `OWNPACE_WHO_WRITES`, off by default, because on managed it may only run
 * once the privacy texts say it. Two processes read the switch: the API,
 * before it offers the page or queues a scan, and the worker, before the
 * scan's job reads a mailbox. `docker compose` hands a container only what
 * its service names, so a switch set in `.env` and forwarded to one of the
 * two would start scans that the other half refuses, or offer a page whose
 * scans never read.
 *
 * `scripts/a-knob-the-tasks-can-never-see.unit.test.ts` holds what the jobs
 * read as `process.env.X`; this switch is read through one function of
 * `@openmig/shared`, which that guard cannot see, so it is held here by name:
 * `deploy/compose/managed.yml` hands it to the api and to the worker,
 * `deploy/compose/managed.env.example` carries it empty, only exactly `true`
 * turns it on, and the job and the doors both ask the one function.
 */

import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as parseYaml } from 'yaml';
import {
  WHO_WRITES_ACCOUNTS_SWITCH,
  WHO_WRITES_SWITCH,
  whoWritesAvailability,
  whoWritesFromAccountsAvailability,
} from '@openmig/shared';

const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (path: string): string => readFileSync(join(REPO_ROOT, path), 'utf8');

describe('the switch', () => {
  it('is on for exactly true, and off for everything else', () => {
    expect(WHO_WRITES_SWITCH).toBe('OWNPACE_WHO_WRITES');
    expect(whoWritesAvailability({ OWNPACE_WHO_WRITES: 'true' })).toBe(true);
    for (const off of [undefined, '', 'TRUE', 'True', '1', 'yes', 'on', ' true', 'false']) {
      expect(whoWritesAvailability({ OWNPACE_WHO_WRITES: off }), String(off)).toBe(false);
    }
  });

  it('is handed to the api and to the worker, each from the stack’s .env, empty by default', () => {
    const services = (parseYaml(read('deploy/compose/managed.yml')) as {
      services: Record<string, { environment?: Record<string, unknown> }>;
    }).services;
    for (const service of ['api', 'worker']) {
      expect(services[service]?.environment?.[WHO_WRITES_SWITCH], `the ${service} service is not handed ${WHO_WRITES_SWITCH}`).toBe(
        `\${${WHO_WRITES_SWITCH}:-}`,
      );
    }
  });

  it('is in the managed env example, unset, with the words that say when it may be set', () => {
    const example = read('deploy/compose/managed.env.example');
    expect(example).toMatch(new RegExp(`^${WHO_WRITES_SWITCH}=$`, 'm'));
    // Since 2026-12-26 the policy says it (§4.7), so the words say where it may be set: only where that policy is published.
    expect(example).toMatch(/The privacy policy says what the list reads and keeps since 2026-12-26/);
    expect(example).toMatch(/Set it only on a stack whose published policy has that section/);
  });

  it('is offered to an appliance’s owner commented out, so that it is off until they choose', () => {
    const example = read('deploy/selfhost/selfhost.env.example');
    expect(example).toMatch(new RegExp(`^#${WHO_WRITES_SWITCH}=true$`, 'm'));
    expect(example).not.toMatch(new RegExp(`^${WHO_WRITES_SWITCH}=`, 'm'));
  });

  it('is asked through the one function by the scan’s job, the managed doors and the appliance’s', () => {
    for (const file of [
      'apps/worker/src/jobs/run-correspondent-scan.ts',
      'apps/api/src/routes/correspondents.ts',
      'apps/selfhost/src/correspondents.ts',
    ]) {
      expect(read(file), file).toContain('whoWritesAvailability(process.env)');
      expect(read(file), `${file} reads the switch by its own name`).not.toContain(`process.env.${WHO_WRITES_SWITCH}`);
    }
  });

  /**
   * THE SECOND SWITCH (workplan 0188 §12): a list made from an account that
   * is in no migration yet. The privacy policy does not say that yet, so it
   * is a switch of its own, off wherever the first is on today. The same
   * holds for it: both halves read it, by one function, and the example says
   * when it may be set.
   */
  describe('and a list made from an account has a switch of its own', () => {
    it('is handed to the api and to the worker, each from the stack’s .env, empty by default', () => {
      const services = (parseYaml(read('deploy/compose/managed.yml')) as {
        services: Record<string, { environment?: Record<string, unknown> }>;
      }).services;
      for (const service of ['api', 'worker']) {
        expect(
          services[service]?.environment?.[WHO_WRITES_ACCOUNTS_SWITCH],
          `the ${service} service is not handed ${WHO_WRITES_ACCOUNTS_SWITCH}`,
        ).toBe(`\${${WHO_WRITES_ACCOUNTS_SWITCH}:-}`);
      }
    });

    it('is in the managed env example, unset, with the words that say the policy does not say it yet', () => {
      const example = read('deploy/compose/managed.env.example');
      expect(example).toMatch(new RegExp(`^${WHO_WRITES_ACCOUNTS_SWITCH}=$`, 'm'));
      expect(example).toMatch(/The privacy policy does not say this yet/);
      expect(example).toMatch(/Leave it unset on every\n# stack whose published policy does not say it/);
    });

    it('is not offered to an appliance’s owner: an appliance has no account apart from its migrations', () => {
      expect(read('deploy/selfhost/selfhost.env.example')).not.toContain(WHO_WRITES_ACCOUNTS_SWITCH);
      expect(read('apps/selfhost/src/correspondents.ts')).not.toContain('whoWritesFromAccountsAvailability');
    });

    it('is on only with the list’s own switch, and only for exactly true', () => {
      const on = (env: Record<string, string>) => whoWritesFromAccountsAvailability(env);
      expect(on({ [WHO_WRITES_SWITCH]: 'true', [WHO_WRITES_ACCOUNTS_SWITCH]: 'true' })).toBe(true);
      expect(on({ [WHO_WRITES_ACCOUNTS_SWITCH]: 'true' })).toBe(false);
      expect(on({ [WHO_WRITES_SWITCH]: 'true' })).toBe(false);
      for (const value of ['', 'TRUE', '1', 'yes', ' true']) {
        expect(on({ [WHO_WRITES_SWITCH]: 'true', [WHO_WRITES_ACCOUNTS_SWITCH]: value }), value).toBe(false);
      }
    });

    it('is asked through the one function by the scan’s job and the account’s doors, and by its own name nowhere', () => {
      for (const file of ['apps/worker/src/jobs/run-correspondent-scan.ts', 'apps/api/src/routes/correspondents/accounts.ts']) {
        expect(read(file), file).toContain('whoWritesFromAccountsAvailability(process.env)');
        expect(read(file), `${file} reads the switch by its own name`).not.toContain(`process.env.${WHO_WRITES_ACCOUNTS_SWITCH}`);
      }
    });
  });
});
