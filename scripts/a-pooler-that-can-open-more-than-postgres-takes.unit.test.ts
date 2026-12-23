// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A POOLER THAT CAN OPEN MORE THAN POSTGRES TAKES (2026-12-23).
 *
 * The managed stack's services reach Postgres through PgBouncer, which keeps a
 * pool of server connections for each role: `default_pool_size`, and
 * `reserve_pool_size` more for a client that waited
 * (`deploy/compose/pgbouncer/pgbouncer.ini`). Nothing there caps the roles
 * together, and nothing in `deploy/compose/managed.yml` set Postgres's
 * `max_connections`, so it was PostgreSQL's own default of 100, 3 of them kept
 * for a superuser. The file's comment said the two were checked against each
 * other, for three roles. Nothing checked, and since ADR-0054 a fourth role,
 * the jobs', has a pool of its own.
 *
 * Added up, the four pools alone can open 120. Past the limit Postgres
 * refuses every new connection but a superuser's, and not only the pooler's:
 * the identity provider connects by itself, so a burst of copying could stop a
 * sign-in. No run is known to have come near it: a pool holds a connection for
 * one transaction, and the busiest tick measured had 24 open at once
 * (`pgbouncer.ini`'s comment). Since the same day `managed.yml` tells Postgres
 * 200, and it fits.
 *
 * WHAT THIS HOLDS.
 *
 *  1. THE SUM IS MADE FROM THE FILES: each role whose URL in `managed.yml`
 *     names the pooler, times what `pgbouncer.ini` gives a role, less whatever
 *     cap that file sets on them together; and each service that names
 *     Postgres itself (`DIRECT`). A service that starts to connect by itself
 *     fails until it is listed with what it can open.
 *  2. IT FITS. A fifth role, a larger pool or a lower limit fails here when
 *     it no longer does. A gap somebody means to leave is written down
 *     (`KNOWN_SHORT`), and a note that is no longer the gap fails too.
 *
 * WHAT IT DOES NOT COUNT: the pooler's own lookup role (`auth_user`), which is
 * connected while a client signs in; the scripts an operator runs, which
 * connect as the superuser one at a time; and, for a service whose own limit
 * no file here states, more than one connection. The sum is the least that
 * can be opened, never the most.
 */

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as parseYaml } from 'yaml';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const COMPOSE = 'deploy/compose/managed.yml';
const POOLER = 'deploy/compose/pgbouncer/pgbouncer.ini';
const read = (rel: string) => readFileSync(join(ROOT, rel), 'utf8');

/** PostgreSQL's own defaults, for what `managed.yml` does not set. */
const POSTGRES_DEFAULTS = { max_connections: 100, superuser_reserved_connections: 3, reserved_connections: 0 } as const;

/**
 * Every service that connects to Postgres itself, and the most it can hold
 * open; `null` where nothing in this repository says, and then it is counted
 * as one.
 */
const DIRECT: Readonly<Record<string, { readonly most: number | null; readonly why: string }>> = {
  api: {
    most: 1,
    why: 'the two migration chains at its start, one after the other on a connection each closes, and after them the audit key’s pool of one (apps/api/src/index.ts)',
  },
  zitadel: {
    most: null,
    why: 'the identity provider’s own pool; managed.yml sets no ZITADEL_DATABASE_POSTGRES_MAXOPENCONNS, so its default holds, which no file here records',
  },
  nextcloud: {
    most: null,
    why: 'the demo’s Nextcloud, on a test stack and not on live: one connection for each request PHP is answering (managed.yml says why it passes the pooler by)',
  },
};

/** A gap left standing on purpose, or `null` where what can be opened fits: 123 in 97 until 2026-12-23. */
const KNOWN_SHORT = null as { readonly canOpen: number; readonly room: number } | null;

interface Service {
  readonly environment?: Record<string, unknown>;
  readonly command?: unknown;
}

const servicesOf = (compose: string) => (parseYaml(compose) as { services: Record<string, Service> }).services;

/** The roles a service reaches Postgres as through the pooler: the user in each URL whose host is the pooler's. */
export function pooledRoles(compose: string): string[] {
  const roles = new Set<string>();
  for (const service of Object.values(servicesOf(compose))) {
    for (const value of Object.values(service.environment ?? {})) {
      const url = /^postgres(?:ql)?:\/\/((?:\$\{[^}]*\}|[^:@/$])+):(?:\$\{[^}]*\}|[^@$])*@(?:\$\{DB_HOST:-pgbouncer\}|pgbouncer):/.exec(String(value));
      if (url) roles.add(url[1]!);
    }
  }
  return [...roles].sort();
}

/** The services that name Postgres itself: in a URL, or as the host beside a database's name. */
export function directServices(compose: string): string[] {
  return Object.entries(servicesOf(compose))
    .filter(([, service]) =>
      Object.entries(service.environment ?? {}).some(([key, value]) => /@postgres:5432\//.test(String(value)) || (/POSTGRES_HOST$/.test(key) && value === 'postgres')),
    )
    .map(([name]) => name)
    .sort();
}

/** A setting of the pooler's file, or `null` when no line sets it. */
export function poolerSetting(ini: string, name: string): number | null {
  const line = ini.split('\n').find((l) => new RegExp(`^${name}\\s*=`).test(l));
  return line === undefined ? null : Number(line.split('=')[1]);
}

/** A setting of the Postgres `managed.yml` starts: its command's `-c name=value`, or PostgreSQL's default. */
export function postgresSetting(compose: string, name: keyof typeof POSTGRES_DEFAULTS): number {
  const command = servicesOf(compose)['postgres']?.command;
  const words = Array.isArray(command) ? command.map(String) : String(command ?? '').split(/\s+/);
  const set = words.map((w) => w.replace(/^-c/, '')).find((w) => w.startsWith(`${name}=`));
  return set === undefined ? POSTGRES_DEFAULTS[name] : Number(set.split('=')[1]);
}

/** The least that can be opened at once, and the room Postgres has for it. */
export function sum(compose: string, ini: string): { canOpen: number; pooled: number; room: number } {
  const perRole = (poolerSetting(ini, 'default_pool_size') ?? NaN) + (poolerSetting(ini, 'reserve_pool_size') ?? NaN);
  // `0` is PgBouncer's word for no limit.
  const cap = poolerSetting(ini, 'max_db_connections') || Infinity;
  const pooled = Math.min(pooledRoles(compose).length * perRole, cap);
  const direct = directServices(compose).reduce((n, name) => n + (DIRECT[name]?.most ?? 1), 0);
  const room =
    postgresSetting(compose, 'max_connections') - postgresSetting(compose, 'superuser_reserved_connections') - postgresSetting(compose, 'reserved_connections');
  return { canOpen: pooled + direct, pooled, room };
}

describe('what can be opened on the managed stack’s Postgres', () => {
  const compose = read(COMPOSE);
  const ini = read(POOLER);

  it('finds the roles behind the pooler and the services that go straight to Postgres (1)', () => {
    expect(pooledRoles(compose)).toEqual(['${APP_DB_USER:-app_user}', '${POSTGRES_USER:-openmigrate}', 'ownpace_jobs', 'ownpace_system']);
    expect(
      directServices(compose),
      'a service that connects to Postgres itself is not in DIRECT, or one in it no longer does: list it with the most it can hold open',
    ).toEqual(Object.keys(DIRECT).sort());
    for (const [name, { why }] of Object.entries(DIRECT)) expect(why.length, `${name} gives no reason`).toBeGreaterThan(60);
    expect(poolerSetting(ini, 'default_pool_size')).toBeGreaterThan(0);
    expect(poolerSetting(ini, 'reserve_pool_size')).toBeGreaterThanOrEqual(0);
  });

  it('fits what Postgres takes, or falls short by exactly what is written down (2)', () => {
    const { canOpen, pooled, room } = sum(compose, ini);
    const said =
      `the pools can open ${pooled} and every service together at least ${canOpen}; Postgres has room for ${room} beside its superuser. ` +
      'Either give Postgres more (max_connections, in managed.yml’s postgres command) or the pools less (max_db_connections, which caps them together, in pgbouncer.ini).';
    if (KNOWN_SHORT === null) expect(canOpen, said).toBeLessThanOrEqual(room);
    else {
      expect({ canOpen, room }, `KNOWN_SHORT is not the gap any more: ${said}`).toEqual(KNOWN_SHORT);
      expect(canOpen, 'it fits now: set KNOWN_SHORT to null, so that it stays so').toBeGreaterThan(room);
    }
  });

  it('counts a fifth role, a larger pool, a cap on them together, a Postgres told its limit, and a service that goes straight there', () => {
    // From the real files with neither way out taken, so that taking one
    // changes KNOWN_SHORT and nothing here.
    const uncapped = ini.replace(/^max_db_connections.*\n/m, '');
    const changed = (text: string, from: string | RegExp, to: string): string => {
      const next = text.replace(from, to);
      expect(next, String(from)).not.toBe(text);
      return next;
    };
    const now = sum(compose, uncapped);
    const url = /^( +)SYSTEM_DATABASE_URL: /m;
    const fifth = changed(compose, url, '$1FIFTH_DATABASE_URL: postgresql://a_fifth_role:x@${DB_HOST:-pgbouncer}:${DB_PORT:-6432}/x\n$1SYSTEM_DATABASE_URL: ');
    expect(sum(fifth, uncapped).canOpen).toBe(now.canOpen + now.pooled / pooledRoles(compose).length);
    // The same role in two services is one pool.
    expect(pooledRoles(changed(compose, url, '$1AGAIN_DATABASE_URL: postgresql://ownpace_system:x@${DB_HOST:-pgbouncer}:${DB_PORT:-6432}/x\n$1SYSTEM_DATABASE_URL: '))).toEqual(pooledRoles(compose));
    expect(sum(compose, changed(uncapped, /^default_pool_size = \d+$/m, 'default_pool_size = 60')).canOpen).toBeGreaterThan(now.canOpen);
    // A cap on the pools together; 0 is PgBouncer's word for none.
    expect(sum(compose, changed(uncapped, /^reserve_pool_timeout/m, 'max_db_connections = 80\nreserve_pool_timeout')).pooled).toBe(80);
    expect(sum(compose, changed(uncapped, /^reserve_pool_timeout/m, 'max_db_connections = 0\nreserve_pool_timeout')).pooled).toBe(now.pooled);
    // What Postgres is told, in either way a command is written, and its defaults when it is told nothing.
    expect(postgresSetting('services:\n  postgres:\n    command: [postgres, -c, max_connections=200]\n', 'max_connections')).toBe(200);
    expect(postgresSetting('services:\n  postgres:\n    command: postgres -cmax_connections=150\n', 'max_connections')).toBe(150);
    expect(postgresSetting('services:\n  postgres:\n    image: postgres\n', 'max_connections')).toBe(100);
    expect(directServices(changed(compose, url, '$1X_URL: postgresql://x:y@postgres:5432/z\n$1SYSTEM_DATABASE_URL: '))).toContain('worker');
  });
});
