// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A MAIL AN EARLIER NIGHT ANSWERED FOR (workplans 0144 T8 and 0189 T22;
 * 2026-12-30).
 *
 * The managed gate closes an organisation of its own every night, and then asks
 * the mail catcher whether the operator was told. The catcher keeps what it
 * caught, and the organisation had the same id every night. So from the second
 * night on, the mail about an earlier close could answer for this one, and the
 * gate would have stayed green with nobody told. The mail that the
 * organisation's own people get since 0189 T22 was not asked after at all.
 *
 * Now each run closes an organisation with an id and a name of its own, and
 * asks for both mails. No pull request runs the gate (the maintainer dispatches
 * it), so this runs its sections exactly as the script has them: the invitation
 * answered three ways, the close and the reopen, and the mails. The `curl` and
 * the `jq` are the real ones, and the database is PostgreSQL in this process,
 * with both migration chains. The API and the catcher are stand-ins, and the
 * catcher holds the mails of earlier nights from the start.
 *
 *  - it passes when both mails came, and leaves nothing of its own;
 *  - it fails when the operator's or the organisation's own did not come, or
 *    when that one went to somebody else, whatever earlier nights sent;
 *  - what a run that died here left is removed, also when it had closed its
 *    organisation, and nobody else's organisation is.
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pgliteDriver, runMigrations, type LedgerDriver } from '@openmig/ledger';
import { runManagedMigrations } from '@openmig/managed';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const script = readFileSync(join(ROOT, 'deploy/compose/smoke-managed.sh'), 'utf8');

/** A function the gate defines, exactly as written there. */
function defined(name: string): string {
  const oneLine = new RegExp(`^${name}\\(\\) \\{.*\\}$`, 'm').exec(script);
  if (oneLine) return oneLine[0];
  const block = new RegExp(`^${name}\\(\\) \\{[\\s\\S]*?^\\}$`, 'm').exec(script);
  if (!block) throw new Error(`smoke-managed.sh no longer defines ${name}()`);
  return block[0];
}

/** From the invitation to the mail that the sign-in service sends itself. */
const FROM = 'note "an invitation, answered three ways"';
// The section after the two: the one that invites somebody by mail, held by a test of its own.
const TO = '# ---------- an owner invites somebody by mail, and they join (workplan 0156 T3) ----------';
const sections = script.slice(script.indexOf(FROM), script.indexOf(TO));

const INVITEE = 'smoke-invitee-4242@smoke.local';
const OPERATOR = 'operator@example.test';

interface Mail {
  readonly Subject: string;
  readonly to: string;
  readonly text: string;
}

/**
 * What earlier nights left in the catcher: one from before 2026-12-30, with the
 * id that was the same every night, and one with an id and a name of its own.
 */
const EARLIER_NIGHTS: readonly Mail[] = [
  ['00990001-e29b-41d4-a716-446655440001', 'Smoke Org 1'],
  ['00990001-e29b-41d4-a716-261229033000', 'Smoke Org 1 261229033000'],
].flatMap(([id, name]) => [
  { Subject: 'Ownpace — an organisation was closed by its owner', to: OPERATOR, text: `Organisation: ${id}` },
  { Subject: `Ownpace — ${name} is closed`, to: INVITEE, text: `Organisation: ${name}` },
]);

/** What a stack does wrong, if anything. */
type Fault = 'the operator is not told' | 'its own owner is not told' | 'its own mail goes to somebody else';

let driver: LedgerDriver;

/** As `psql -At` prints it: a column between bars, a row to a line, true as `t`. */
async function psql(text: string): Promise<string> {
  const conn = await driver.acquire();
  try {
    const { rows } = await conn.query<Record<string, unknown>>(text);
    const shown = (value: unknown): string => (value === null ? '' : typeof value === 'boolean' ? (value ? 't' : 'f') : String(value));
    return rows.map((row) => `${Object.values(row).map(shown).join('|')}\n`).join('');
  } finally {
    await conn.release();
  }
}

/** The API as the sections ask it, over the same database, and the catcher. */
function stack(fault: Fault | undefined) {
  const mails: Mail[] = [...EARLIER_NIGHTS];
  const whose = async (tenant: string) => (await psql(`SELECT name FROM tenant WHERE id = '${tenant}'`)).trim();

  const api = async (method: string, path: string, body: Record<string, unknown>): Promise<[number, unknown]> => {
    if (path === '/api/me') {
      const open = await psql(`SELECT tenant_id FROM tenant_member WHERE email = '${INVITEE}' AND status = 'invited'`);
      return [200, { invitations: open.split('\n').filter(Boolean).map((tenantId) => ({ tenantId })) }];
    }
    if (path === '/api/access-requests' && method === 'POST') {
      mails.push({ Subject: `Ownpace — ${String(body.email)} asked for access`, to: OPERATOR, text: String(body.email) });
      return [201, { received: true }];
    }
    const [, , , tenant = '', door = ''] = path.split('/');
    if (door === 'accept') {
      await psql(`UPDATE tenant_member SET status = 'active', user_id = 'smoke-invitee-4242' WHERE tenant_id = '${tenant}'`);
      return [200, { status: 'active' }];
    }
    if (door === 'decline') {
      await psql(`UPDATE tenant_member SET status = 'declined' WHERE tenant_id = '${tenant}'`);
      return [200, { status: 'declined' }];
    }
    const purgeAfter = (await psql(`SELECT purge_after::date FROM tenant_closure WHERE tenant_id = '${tenant}'`)).trim();
    if (door === 'closure') return [200, purgeAfter ? { closed: true, purgeAfter } : { closed: false }];
    if (door === 'reopen') return [200, (await psql(`DELETE FROM tenant_closure WHERE tenant_id = '${tenant}'`), { reopened: true })];
    if (door !== 'close') return [404, { error: 'no_such_door' }];
    if (purgeAfter) return [409, { error: 'already_closed' }];
    await psql(
      `INSERT INTO tenant_closure (tenant_id, closed_at, purge_after) VALUES ('${tenant}', now(), now() + interval '${Number(body.windowDays)} days')`,
    );
    const name = await whose(tenant);
    if (fault !== 'the operator is not told')
      mails.push({ Subject: 'Ownpace — an organisation was closed by its owner', to: OPERATOR, text: `Organisation: ${tenant}` });
    if (fault !== 'its own owner is not told')
      mails.push({
        Subject: `Ownpace — ${name} is closed`,
        to: fault === 'its own mail goes to somebody else' ? 'somebody@example.test' : INVITEE,
        text: `Organisation: ${name}`,
      });
    return [200, { purgeAfter: (await psql(`SELECT purge_after::date FROM tenant_closure WHERE tenant_id = '${tenant}'`)).trim() }];
  };

  const answer = async (req: IncomingMessage, text: string): Promise<[number, string]> => {
    const url = new URL(req.url ?? '', 'http://stand-in');
    if (url.pathname === '/test/sql') return [200, await psql(text)];
    if (url.pathname === '/mailpit/api/v1/messages') return [200, JSON.stringify({ total: mails.length })];
    if (url.pathname === '/mailpit/api/v1/search') {
      // As Mailpit looks: each word, or the words between two quotes, in all that a mail says.
      const words = (url.searchParams.get('query') ?? '').match(/"[^"]+"|\S+/g) ?? [];
      const found = mails.filter((mail) => words.every((w) => `${mail.to} ${mail.Subject} ${mail.text}`.includes(w.replaceAll('"', ''))));
      return [200, JSON.stringify({ messages_count: found.length, messages: found.map(({ Subject, to }) => ({ Subject, To: [{ Address: to }] })) })];
    }
    const [code, body] = await api(req.method!, url.pathname, text ? (JSON.parse(text) as Record<string, unknown>) : {});
    return [code, JSON.stringify(body)];
  };

  return createServer((req: IncomingMessage, res: ServerResponse) => {
    let text = '';
    req.on('data', (d: Buffer) => (text += d.toString()));
    req.on('end', () => {
      answer(req, text).then(
        ([code, body]) => res.writeHead(code).end(body),
        // A question it was not built for, or that the database refuses: said, never left unanswered.
        (error: unknown) => res.writeHead(500).end(`the stand-in: ${String(error)}`),
      );
    });
  });
}

/** Run the sections against a stack with `fault`. */
async function run(fault?: Fault): Promise<{ readonly out: string; readonly fail: boolean }> {
  const server = stack(fault);
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  const at = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const dir = mkdtempSync(join(tmpdir(), 'smoke-mails-'));
  try {
    const program = [
      'set -uo pipefail',
      'fail=0',
      'SECTION=""',
      'FAIL_REASONS=""',
      `API="${at}"`,
      `SMOKE_MAILPIT="${at}/mailpit"`,
      `INV_EMAIL="${INVITEE}"`,
      'INV_SUB="smoke-invitee-4242"',
      'INV_TOKEN="aaaa.bbbb.cccc"',
      // It reads two settings of the catcher from a stack's own file. There is none.
      'smoke_env_value() { :; }',
      // As psql: a question it cannot answer is a failure, not an empty answer.
      'q() { command curl -sSf --data-binary "$1" -H "Content-Type: text/plain" "$API/test/sql"; }',
      // A wait is a turn here, and no second.
      'sleep() { :; }',
      defined('looks_like_a_jwt'),
      defined('http'),
      defined('note'),
      defined('fail_at'),
      sections,
      'echo "fail=$fail"',
      'printf "%s" "$FAIL_REASONS"',
    ].join('\n');
    writeFileSync(join(dir, 'run.sh'), program);
    // `spawn`, not `spawnSync`: the server answers from this process.
    const out = await new Promise<string>((done, failed) => {
      const env: NodeJS.ProcessEnv = { ...process.env };
      for (const name of ['http_proxy', 'https_proxy', 'all_proxy', 'HTTP_PROXY', 'HTTPS_PROXY', 'ALL_PROXY']) delete env[name];
      const child = spawn('bash', [join(dir, 'run.sh')], { stdio: ['ignore', 'pipe', 'pipe'], env, timeout: 30_000 });
      let said = '';
      child.stdout.on('data', (d: Buffer) => (said += d.toString()));
      child.stderr.on('data', (d: Buffer) => (said += d.toString()));
      child.on('error', failed);
      child.on('close', () => done(said));
    });
    return { out, fail: !out.includes('fail=0') };
  } finally {
    server.closeAllConnections();
    await new Promise<void>((done) => server.close(() => done()));
    rmSync(dir, { recursive: true, force: true });
  }
}

/** Somebody's own organisation: its name begins alike, and its id does not. */
const SOMEBODYS = '7d1f0c1e-3b1a-4c55-9d0e-5a1b2c3d4e5f';
const organisations = async () => (await psql('SELECT name FROM tenant ORDER BY name')).split('\n').filter(Boolean);

beforeAll(async () => {
  driver = pgliteDriver();
  await runMigrations({ driver, logger: () => {} });
  await runManagedMigrations({ driver, logger: () => {} });
}, 120_000);

afterAll(() => driver.end());

beforeEach(async () => {
  await psql('DELETE FROM tenant');
  await psql(`INSERT INTO tenant (id, name, status) VALUES ('${SOMEBODYS}', 'Smoke Org van der Berg', 'active')`);
});

describe('the gate finds the mails of its own close, and of no earlier one (0144 T8, 0189 T22)', () => {
  it('found the sections, so the rest of this file is not vacuous', () => {
    expect(sections).toContain('note "closing a tenant, and changing your mind"');
    expect(sections).toContain('note "an access request, and the mail it produces"');
  });

  it('passes when both came, and leaves nothing of its own', async () => {
    const { out, fail } = await run();
    expect(fail, out).toBe(false);
    for (const said of [
      'offered: 3 invitation(s) before answering',
      'still offered after answering: 1',
      'closure rows after reopen: 0',
      'the operator was told of the close',
      "and so was the organisation's own owner",
    ]) {
      expect(out).toContain(said);
    }
    expect(await organisations()).toEqual(['Smoke Org van der Berg']);
  });

  it.each<[Fault, RegExp]>([
    ['the operator is not told', /the operator was not told that organisation 00990001-e29b-41d4-a716-\d{12} was closed: no such mail within 20s\./],
    ['its own owner is not told', /the owner of 'Smoke Org 1 \d{12}' was not told that it was closed: no such mail to them within 20s\./],
    ['its own mail goes to somebody else', /the owner of 'Smoke Org 1 \d{12}' was not told that it was closed: no such mail to them within 20s\./],
  ])('fails when %s, whatever earlier nights sent', async (fault, said) => {
    const { out, fail } = await run(fault);
    expect(fail, out).toBe(true);
    expect(out).toMatch(said);
    // The one reason, so the other mail was found beside it.
    expect(out.match(/^ {2}- .*\(line \d+\): .*$/gm)).toHaveLength(1);
  });

  it('removes what a run that died here left, its closed organisation too, and nobody else’s', async () => {
    const [closed, open] = ['00990001-e29b-41d4-a716-261229033000', '00990002-e29b-41d4-a716-446655440002'];
    await psql(`INSERT INTO tenant (id, name, status) VALUES ('${closed}', 'Smoke Org 1 261229033000', 'active'), ('${open}', 'Smoke Org 2', 'active')`);
    await psql(`INSERT INTO tenant_closure (tenant_id, closed_at, purge_after) VALUES ('${closed}', now(), now() + interval '7 days')`);
    await psql(
      `INSERT INTO tenant_member (tenant_id, user_id, email, role, status) VALUES ('${open}', 'pending:smoke-7-2', '${INVITEE}', 'owner', 'invited')`,
    );
    const { out, fail } = await run();
    expect(fail, out).toBe(false);
    expect(out).toContain('offered: 3 invitation(s) before answering');
    expect(await organisations()).toEqual(['Smoke Org van der Berg']);
  });
});
