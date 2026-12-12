// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * The redactor, tested against the log it actually has to clean
 * (workplan 0084 T5).
 *
 * `smoke-managed.sh` warns in its own header that runner debug logs print the
 * FULL task environment — `DATABASE_URL`, `SECRET_ENCRYPTION_KEY`, the
 * `tr_prod_` key. The managed nightly uploads that as an artifact, and a CI
 * artifact is downloadable by anyone who can read the repository.
 *
 * So this is the one step whose bug is a credential disclosure, which is why it
 * is a script rather than a shell block inside the workflow: **a `run:` block
 * cannot be tested, and this one has to be.**
 *
 * The fixture is deliberately awkward rather than tidy — secrets appearing
 * bare, inside `KEY=value`, inside a connection string, inside JSON, and twice
 * on one line — because a redactor that only handles `KEY=value` looks correct
 * against a clean fixture and leaks against a real log.
 */

import { randomBytes } from 'node:crypto';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, rmSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SCRIPT = join(REPO_ROOT, 'deploy/compose/redact-evidence.sh');

/** Real-shaped values. None of these is a credential to anything. */
const SECRET_ENCRYPTION_KEY = 'a3f5c9d18e2b47a6b0c1d2e3f4a5b6c7d8e9f0a1b2c3d4e5f6a7b8c9d0e1f2a3';
const JWT_SECRET = '9f8e7d6c5b4a39281706f5e4d3c2b1a09f8e7d6c5b4a39281706f5e4d3c2b1a0';
const TRIGGER_SECRET_KEY = 'tr_prod_A1b2C3d4E5f6G7h8I9j0K1l2';
const POSTGRES_PASSWORD = 'sup3rs3cret-postgres-pw';
const DASHBOARD_ONLY_PASSWORD = 'set-only-in-the-trigger-dashboard-9911';

let dir: string;
let envFile: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'redact-'));
  mkdirSync(join(dir, 'evidence'), { recursive: true });
  envFile = join(dir, '.env');
  writeFileSync(
    envFile,
    [
      '# a comment',
      '',
      `SECRET_ENCRYPTION_KEY=${SECRET_ENCRYPTION_KEY}`,
      `JWT_SECRET=${JWT_SECRET}`,
      `TRIGGER_SECRET_KEY=${TRIGGER_SECRET_KEY}`,
      `POSTGRES_PASSWORD=${POSTGRES_PASSWORD}`,
      'NODE_ENV=production',
      'TRIGGER_PORT=3090',
    ].join('\n'),
  );
});

afterEach(() => rmSync(dir, { recursive: true, force: true }));

function redact(contents: string): string {
  const file = join(dir, 'evidence', 'runner.log');
  writeFileSync(file, contents);
  execFileSync('bash', [SCRIPT, join(dir, 'evidence')], {
    env: { ...process.env, REDACT_ENV_FILE: envFile },
  });
  return readFileSync(file, 'utf8');
}

describe('redact-evidence.sh', () => {
  it('removes every named secret, however it appears in the line', () => {
    const out = redact(
      [
        `SECRET_ENCRYPTION_KEY=${SECRET_ENCRYPTION_KEY}`,
        `bare on its own: ${SECRET_ENCRYPTION_KEY}`,
        `{"jwtSecret":"${JWT_SECRET}","note":"json"}`,
        `two on one line: ${JWT_SECRET} and ${POSTGRES_PASSWORD}`,
        `key=${TRIGGER_SECRET_KEY}`,
      ].join('\n'),
    );
    for (const secret of [
      SECRET_ENCRYPTION_KEY,
      JWT_SECRET,
      TRIGGER_SECRET_KEY,
      POSTGRES_PASSWORD,
    ]) {
      expect(out, secret.slice(0, 12)).not.toContain(secret);
    }
    expect(out).toContain('[REDACTED]');
  });

  it('removes the previous credentials key held during a rotation, hex or base64 (workplan 0186 §9)', () => {
    // Generated here: a rotation's previous key is a key like the current one.
    const previousHex = randomBytes(32).toString('hex');
    const previousBase64 = randomBytes(32).toString('base64');
    for (const previous of [previousHex, previousBase64]) {
      writeFileSync(envFile, `${readFileSync(envFile, 'utf8')}\nSECRET_ENCRYPTION_KEY_PREVIOUS=${previous}\n`);
      const out = redact(`SECRET_ENCRYPTION_KEY_PREVIOUS=${previous}\nbare on its own: ${previous}\n`);
      expect(out.includes(previous), 'the previous key survived redaction').toBe(false);
      expect(out).toContain('[REDACTED]');
    }
  });

  it('removes a password we could NOT name, from a connection string', () => {
    // The case pass 1 cannot cover and pass 2 exists for: a value set directly
    // in the Trigger.dev dashboard never appears in .env, so nothing knows its
    // name. These are the ones nobody remembers to add to a list.
    const out = redact(
      `DATABASE_URL=postgresql://openmigrate:${DASHBOARD_ONLY_PASSWORD}@postgres:5432/openmigrate`,
    );
    expect(out).not.toContain(DASHBOARD_ONLY_PASSWORD);
    // The rest of the URL survives, because it is the part that makes the log
    // useful for debugging.
    expect(out).toContain('postgresql://openmigrate:[REDACTED]@postgres:5432/openmigrate');
  });

  it('removes a tr_ key it was never told about', () => {
    const out = redact('using key tr_prod_ZZZZZZZZ9999aaaaBBBB to enqueue');
    expect(out).not.toContain('tr_prod_ZZZZZZZZ9999aaaaBBBB');
    expect(out).toContain('tr_prod_[REDACTED]');
  });

  it('removes a JWT', () => {
    const jwt =
      'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJ1c2VyLTEiLCJ0ZW5hbnRJZCI6ImEifQ.abc123DEF456';
    const out = redact(`Authorization: Bearer ${jwt}`);
    expect(out).not.toContain(jwt);
    expect(out).toContain('[REDACTED_JWT]');
  });

  it('leaves the diagnostics that make the log worth keeping', () => {
    // A redactor that removes everything is safe and useless. The point of the
    // evidence is to explain a failure.
    const out = redact(
      [
        'NODE_ENV=production',
        'TRIGGER_PORT=3090',
        '[api] verification run 5e2b0000-e29b-41d4-a716-446655440001 -> done',
        'error: connect ECONNREFUSED 172.18.0.7:5432',
      ].join('\n'),
    );
    expect(out).toContain('NODE_ENV=production');
    expect(out).toContain('TRIGGER_PORT=3090');
    expect(out).toContain('verification run 5e2b0000-e29b-41d4-a716-446655440001 -> done');
    expect(out).toContain('ECONNREFUSED 172.18.0.7:5432');
  });

  it("removes a visitor's address from an access line's last field, and keeps the line", () => {
    // Both nginx logs end each line with the X-Forwarded-For NetBird passes
    // on (ops-trust-proxy (b)): a visitor's public address, in no key and no
    // range the address pass knew (review of 2026-09-29).
    const out = redact(
      [
        '100.64.0.1 - - [29/Sep/2026:08:01:02 +0000] "GET /grant/:link HTTP/1.1" 200 512 "-" "Mozilla/5.0" "203.0.113.77"',
        '100.64.0.1 - - [29/Sep/2026:08:01:03 +0000] "GET / HTTP/1.1" 304 0 "-" "Mozilla/5.0" "2001:db8::77, 198.51.100.7"',
      ].join('\n'),
    );
    for (const visitor of ['203.0.113.77', '2001:db8::77', '198.51.100.7']) expect(out, visitor).not.toContain(visitor);
    expect(out).toContain('"GET /grant/:link HTTP/1.1" 200 512 "-" "Mozilla/5.0" "<client-ip>"');
    expect(out).toContain('"GET / HTTP/1.1" 304 0 "-" "Mozilla/5.0" "<client-ip>"');
  });

  it('does not mangle a short non-secret that happens to share a name', () => {
    // Values under eight characters are skipped: replacing a three-character
    // one would rewrite unrelated text all over the log.
    writeFileSync(envFile, 'API_KEY=abc\nNODE_ENV=production\n');
    const out = redact('abc appears in abcdef and in fiabcnal');
    expect(out).toContain('abcdef');
    expect(out).toContain('fiabcnal');
  });

  it('cleans every file in the directory, not just the first', () => {
    writeFileSync(join(dir, 'evidence', 'a.log'), `one ${JWT_SECRET}`);
    writeFileSync(join(dir, 'evidence', 'b.log'), `two ${JWT_SECRET}`);
    execFileSync('bash', [SCRIPT, join(dir, 'evidence')], {
      env: { ...process.env, REDACT_ENV_FILE: envFile },
    });
    expect(readFileSync(join(dir, 'evidence', 'a.log'), 'utf8')).not.toContain(JWT_SECRET);
    expect(readFileSync(join(dir, 'evidence', 'b.log'), 'utf8')).not.toContain(JWT_SECRET);
  });

  it('reads a value the way bash does: quoted, or with a comment after it', () => {
    // env-upsert.sh and check-env-agreement.sh --fix single-quote any value
    // with a space or a `~` in it (a Microsoft client secret has one), and a
    // bare value may carry a comment. Searched for as written, neither was.
    const QUOTED = 's3cr3t-with space~x';
    const COMMENTED = 'plainsecret123';
    writeFileSync(envFile, [`SMTP_PASSWORD='${QUOTED}'`, `OTHER_SECRET=${COMMENTED}   # rotated`, ''].join('\n'));
    const out = redact(`smtp: ${QUOTED}\nother: ${COMMENTED}\n`);
    expect(out).not.toContain(QUOTED);
    expect(out).not.toContain(COMMENTED);
  });

  it('takes a secret full of regex characters literally, and still runs every pass', () => {
    // Unquoted, a value can hold any of them, and one sed error here ended the
    // script before the address and shape passes, over an upload that runs anyway.
    const WEIRD = 'a[b]c*d^e$f\\g/h|i&j.k';
    writeFileSync(envFile, `WEIRD_SECRET='${WEIRD}'\n`);
    const out = redact(`weird: ${WEIRD}\nnear: aXbXcXdXeXfXgXhXiXjXk\nusing tr_prod_ZZZZZZZZ9999aaaaBBBB\n`);
    expect(out).not.toContain(WEIRD);
    expect(out).toContain('aXbXcXdXeXfXgXhXiXjXk');
    expect(out).toContain('tr_prod_[REDACTED]');
  });

  it('still redacts by shape when the .env\'s addresses make a program sed refuses', () => {
    // A tab inside a bind splits own_address_sed's value from its label, and
    // puts a `/` in the replacement. The address pass stands down to the range;
    // the credential pass after it still runs.
    writeFileSync(envFile, 'MAILPIT_BIND=\'192.0.2.7\t/x\'\nTRIGGER_TLS_HOST=100.64.0.1\n');
    const out = redact('postgres://app:hunter2secretpw@db/x\nusing tr_prod_abcdefghijklmnop at 100.64.0.1\n');
    expect(out).not.toContain('hunter2secretpw');
    expect(out).toContain('tr_prod_[REDACTED]');
    expect(out).toContain('<mesh-ip>');
  });

  it("cleans the worker's log, which the smoke keeps beside its own on pg-boss, and keeps each line's queue and run", () => {
    // Workplan 0167 T7: on a stack whose jobs run on pg-boss the runner logs are
    // gone, and the worker's log from the smoke's start is the evidence of what
    // the jobs did, smoke-managed-<run>-worker.log. The worker prints no
    // environment, but a job's error can carry a connection string or a host,
    // and JOBS_DB_PASSWORD is a *PASSWORD* key like the others.
    const JOBS_DB_PASSWORD = 'jobs-role-password-7731aa';
    writeFileSync(envFile, `${readFileSync(envFile, 'utf8')}\nJOBS_DB_PASSWORD=${JOBS_DB_PASSWORD}\nTRIGGER_TLS_HOST=100.64.0.1\n`);
    const run = '[run-delta-sync 0f9c3b52-6b1e-4c1a-9a51-2f7e8d6c4b3a]';
    const file = join(dir, 'evidence', 'smoke-managed-42-worker.log');
    writeFileSync(
      file,
      [
        `${run} error: password authentication failed for user "ownpace_jobs" (${JOBS_DB_PASSWORD})`,
        `${run} at connect postgresql://ownpace_jobs:${JOBS_DB_PASSWORD}@pgbouncer:6432/openmigrate`,
        `[run-discovery 1a2b3c4d-0000-4000-8000-000000000001] connect ETIMEDOUT 100.64.0.1:443`,
        `[managed-sync-tick 2b3c4d5e-0000-4000-8000-000000000002] ${SECRET_ENCRYPTION_KEY}`,
      ].join('\n'),
    );
    execFileSync('bash', [SCRIPT, join(dir, 'evidence')], { env: { ...process.env, REDACT_ENV_FILE: envFile } });
    const out = readFileSync(file, 'utf8');
    for (const secret of [JOBS_DB_PASSWORD, SECRET_ENCRYPTION_KEY, '100.64.0.1']) expect(out, secret).not.toContain(secret);
    expect(out).toContain('postgresql://ownpace_jobs:[REDACTED]@pgbouncer:6432/openmigrate');
    // What makes it worth keeping: which queue and which run said it.
    expect(out).toContain(run);
    expect(out).toContain('[run-discovery 1a2b3c4d-0000-4000-8000-000000000001] connect ETIMEDOUT');
  });

  it('refuses a directory that is not there, rather than silently doing nothing', () => {
    // A redactor that no-ops on a bad path would report success over an
    // unredacted upload.
    expect(() =>
      execFileSync('bash', [SCRIPT, join(dir, 'nope')], {
        env: { ...process.env, REDACT_ENV_FILE: envFile },
        stdio: 'pipe',
      }),
    ).toThrow();
  });
});
