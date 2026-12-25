// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * THE OUTSIDE PROBE KNOWS ITS OWN SERVICES BY WHAT THEY REALLY ANSWER (the
 * owner, 2026-12-25: *"Yes, ask the port"*; workplan 0132 T3 (c)).
 *
 * A port that answers on the front is asked what it is, and fails the probe
 * when the answer is one of live's own services
 * (`scripts/exposure-probe.mjs`, `SERVICE_QUESTIONS`). The probe's own tests
 * hand it answers written beside them, and an answer written by whoever wrote
 * the question proves only that the two agree. This holds each question to
 * the product: the code that answers it, or the file that is served.
 *
 * If one of these fails, a service changed what it answers and the probe
 * would no longer know it: change the question with it.
 */

import { describe, it, expect, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildIdentity } from '@openmig/core';
import {
  ISSUER,
  OTA_ISSUER,
  OTA_NAMES,
  PRODUCTION_NAMES,
  SERVICE_QUESTIONS,
  STATUS_GROUP,
  isBuildStamp,
  isOurStatusList,
  namesIssuer,
  namesOwnpace,
} from './exposure-probe.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (path: string) => readFileSync(join(ROOT, path), 'utf8');
const COMMIT = '0123456789abcdef0123456789abcdef01234567';
const question = (path: string, host: string | null = null) => {
  const found = SERVICE_QUESTIONS.find((q) => q.path === path && q.host === host);
  if (!found) throw new Error(`the probe no longer asks ${host ?? 'the address'} for ${path}`);
  return found;
};
const answered = (body: string, headers: Array<[string, string]> = []) => ({ kind: 'http' as const, status: 200, headers, body });

describe('the API', () => {
  const saved = { ...process.env };
  afterEach(() => {
    process.env = { ...saved };
  });

  it('answers /api/version with its own build identity, which the probe reads as a build stamp', () => {
    const api = read('apps/api/src/index.ts');
    expect(api).toMatch(/const version = \(req: Request, res: Response\) => \{\s*res\.json\(buildIdentity\(\)\);\s*\};/);
    expect(api).toContain("app.get('/api/version', version);");
    // As the images stamp it (apps/api/Dockerfile): a version and the commit in full.
    process.env.OPENMIG_VERSION = '0.2.0-alpha.47';
    process.env.OPENMIG_COMMIT = COMMIT;
    const body = JSON.stringify(buildIdentity());
    expect(isBuildStamp(body)).toBe(true);
    expect(question('/api/version').ours(answered(body))).toBe(true);
  });

  it('is given its commit in full by the build: the image takes it, and a bring-up reads it from git', () => {
    // An image that was given none answers "unknown", which is no build stamp.
    expect(read('apps/api/Dockerfile')).toMatch(/^ARG GIT_SHA=unknown\nENV OPENMIG_COMMIT=\$GIT_SHA$/m);
    expect(read('deploy/compose/bootstrap-managed.sh')).toContain('GIT_SHA="$(git -C "$REPO_ROOT" rev-parse HEAD 2>/dev/null || echo unknown)"');
    delete process.env.OPENMIG_COMMIT;
    expect(isBuildStamp(JSON.stringify(buildIdentity()))).toBe(false);
  });
});

describe('the app', () => {
  it('serves version.json with the two values of its stamp, which the probe reads as a build stamp', () => {
    const vite = read('apps/web/vite.config.ts');
    // The stamp's two keys, and the file they are written to.
    expect(vite).toMatch(/stamp = \{\s*version: stamped\('import\.meta\.env\.VITE_VERSION'\),\s*commit: stamped\('import\.meta\.env\.VITE_COMMIT'\),\s*\};/);
    expect(vite).toContain("this.emitFile({ type: 'asset', fileName: 'version.json', source: `${JSON.stringify(stamp)}\\n` });");
    const body = `${JSON.stringify({ version: '0.2.0-alpha.47', commit: COMMIT })}\n`;
    expect(question('/version.json').ours(answered(body))).toBe(true);
  });

  it('names Ownpace on its first page, which is what the last question looks for', () => {
    const page = read('apps/web/index.html');
    expect(page).toMatch(/<title>[^<]*Ownpace[^<]*<\/title>/);
    expect(namesOwnpace(answered(page))).toBe(true);
    expect(question('/').ours(answered(page))).toBe(true);
  });
});

describe('the sign-in service', () => {
  it('is asked by each stack\'s own issuer name, and is known by the issuer its document names', () => {
    expect(PRODUCTION_NAMES).toContain(new URL(ISSUER).host);
    expect(OTA_NAMES).toContain(new URL(OTA_ISSUER).host);
    const live = question('/.well-known/openid-configuration', new URL(ISSUER).host);
    const ota = question('/.well-known/openid-configuration', new URL(OTA_ISSUER).host);
    // OpenID Connect Discovery 1.0, section 3: the document's `issuer` is the issuer asked.
    expect(live.ours(answered(JSON.stringify({ issuer: ISSUER, jwks_uri: `${ISSUER}/oauth/v2/keys` })))).toBe(true);
    expect(ota.ours(answered(JSON.stringify({ issuer: OTA_ISSUER })))).toBe(true);
    expect(live.ours(answered(JSON.stringify({ issuer: OTA_ISSUER })))).toBe(false);
    expect(namesIssuer(JSON.stringify({ issuer: ISSUER }), ISSUER)).toBe(true);
  });

  it('is told its name by the stack, as the API verifies it', () => {
    // The API refuses a document that names another issuer than the one asked
    // (`discoverJwksUri`), so a sign-in service that answers our name is ours.
    expect(read('apps/api/src/middleware/auth.ts')).toContain('if (document.issuer !== issuer) {');
  });
});

describe('the status page', () => {
  it('gives its own rows the group the probe looks for, and the smoke reads the same list by it', () => {
    const gatus = read('deploy/compose/gatus.yaml');
    const groups = [...gatus.matchAll(/^\s+group: (.+)$/gm)].map((m) => m[1]!.trim());
    expect(groups).toContain(STATUS_GROUP);
    expect(read('deploy/compose/smoke-managed.sh')).toContain(
      `"\${STATUS}/api/v1/endpoints/statuses" 2>/dev/null \\\n    | jq -r '[.[] | select(.group == "${STATUS_GROUP}" and .name == "Identity provider")][0]`,
    );
    const list = JSON.stringify([{ name: 'Identity provider', group: STATUS_GROUP, key: 'ownpace_identity-provider', results: [] }]);
    expect(isOurStatusList(list)).toBe(true);
    expect(question('/api/v1/endpoints/statuses').ours(answered(list))).toBe(true);
  });
});
