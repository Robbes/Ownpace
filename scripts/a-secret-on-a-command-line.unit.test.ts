// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A SECRET ON A COMMAND LINE (0006 §AG: an outside, read-only check of
 * 2026-12-22, RSK-11).
 *
 * Zitadel's masterkey was an argument, `--masterkey "${ZITADEL_MASTERKEY}"`.
 * Compose wrote the key into the container's command, which every user on the
 * host reads with `ps` and `docker inspect` shows. A process's environment is
 * readable only by its own user and root, so the key moved there, and Zitadel
 * reads it with `--masterkeyFromEnv`. This holds every service of every stack
 * file to that: no secret that Compose interpolates goes into a command, an
 * entrypoint or a healthcheck. `$${NAME}` is still allowed: the container's
 * own shell expands it from its environment, and the value never appears on a
 * command line.
 */

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as parseYaml } from 'yaml';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (file: string): string => readFileSync(join(ROOT, file), 'utf8');

const STACK_FILES = [
  'deploy/compose/managed.yml',
  'deploy/compose/dev.yml',
  'deploy/compose/dev.ci.yml',
  'deploy/compose/www.yml',
  'deploy/selfhost/compose.yml',
  'deploy/selfhost/compose.dev.yml',
  'deploy/selfhost/compose.drill.yml',
  'deploy/selfhost/compose.pglite.yml',
  'deploy/selfhost/compose.upgrade.yml',
];

/** A name that holds a secret, by the names this repository gives them. */
const SECRET_NAME = /(PASSWORD|SECRET|MASTERKEY|TOKEN|_KEY|_PAT)(_|$)/;

interface Service {
  readonly command?: unknown;
  readonly entrypoint?: unknown;
  readonly healthcheck?: { readonly test?: unknown };
  readonly environment?: Record<string, unknown> | string[];
}

function services(file: string): Record<string, Service> {
  const doc = parseYaml(read(file), { logLevel: 'error' }) as { services?: Record<string, Service | null> };
  return (doc.services ?? {}) as Record<string, Service>;
}

const asText = (value: unknown): string =>
  value === undefined || value === null ? '' : Array.isArray(value) ? value.join(' ') : String(value);

/** Every `${NAME…}` Compose interpolates in `text`: not `$${NAME}`, which it leaves to the container. */
const interpolated = (text: string): string[] =>
  [...text.matchAll(/(?<!\$)\$\{([A-Za-z_][A-Za-z0-9_]*)/g)].map((m) => m[1]!);

describe('no secret on a command line', () => {
  it('reads every stack file, and finds commands in them', () => {
    const commands = STACK_FILES.flatMap((f) => Object.values(services(f))).filter(
      (s) => s.command !== undefined || s.healthcheck?.test !== undefined,
    );
    expect(commands.length).toBeGreaterThan(5);
  });

  it.each(STACK_FILES)('%s interpolates no secret into a command, an entrypoint or a healthcheck', (file) => {
    const found: string[] = [];
    for (const [name, svc] of Object.entries(services(file))) {
      for (const [where, value] of [
        ['command', svc.command],
        ['entrypoint', svc.entrypoint],
        ['healthcheck', svc.healthcheck?.test],
      ] as const) {
        for (const key of interpolated(asText(value)).filter((k) => SECRET_NAME.test(k))) {
          found.push(`${name} ${where}: \${${key}}`);
        }
      }
    }
    expect(found, `${file} puts a secret on a command line, where ps and docker inspect read it`).toEqual([]);
  });

  it("Zitadel reads its masterkey from its environment, which still refuses to start without one", () => {
    const zitadel = services('deploy/compose/managed.yml')['zitadel']!;
    expect(asText(zitadel.command)).toContain('--masterkeyFromEnv');
    expect(asText(zitadel.command)).not.toMatch(/--masterkey(?!FromEnv)/);
    const env = zitadel.environment as Record<string, unknown>;
    expect(String(env['ZITADEL_MASTERKEY'])).toMatch(/^\$\{ZITADEL_MASTERKEY:\?/);
  });
});
