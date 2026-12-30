// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * AN ENDING NOBODY PRESSED ON A REAL STACK (workplan 0128 T3, 0117 T2; 0179
 * T10, 2026-12-23).
 *
 * *End* and *Keep copying* for one data type, and *Read everything back*, had
 * no caller in the managed gate. The appliance's gate ends and keeps (0179
 * T6); on managed the presses change what the scheduled tick starts, and the
 * read-back is a job of its own, so a tick that went on copying what somebody
 * ended, or passed over what they kept, would have merged green and shown
 * itself to them.
 *
 * The smoke's section *one data type ended, one kept, and everything read
 * back* presses all three on two migrations of its own and takes them back. No
 * pull request runs the gate (the maintainer dispatches it), so this runs the
 * section exactly as the script has it, with the real `curl` and `jq`, against
 * a stand-in of the API, the database and the demo Nextcloud that keeps state.
 * Its clock is the script's own `sleep`: a pass, a read-back and a tick each
 * take one.
 *
 *  - it passes against a stack that does what its routes say;
 *  - it fails on each fault it exists to catch: a copy missing or unread, a
 *    press that is refused or that ends more than one data type, a tick that
 *    runs what ended or passes over what was kept, an answer that still
 *    counts for a copy that was written again after it, and a change on the
 *    old side that is written over what is kept (2026-12-24);
 *  - it fails when a migration is finished and its organisation is not mailed
 *    about it (0189 T22), whatever an earlier run's mail in the catcher says;
 *  - each wait has a limit, and says what it waited for when the limit comes;
 *  - what it added is gone afterwards, the copies before the migrations, and
 *    an earlier run's leftovers first; what was there before stays.
 */

import { describe, it, expect } from 'vitest';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { confirmedListCsv, type ConfirmedRowView } from '../packages/shared/src/confirmed-list.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const script = readFileSync(join(ROOT, 'deploy/compose/smoke-managed.sh'), 'utf8');

/** A function the smoke defines, exactly as written there. */
function defined(name: string): string {
  const oneLine = new RegExp(`^${name}\\(\\) \\{.*\\}$`, 'm').exec(script);
  if (oneLine) return oneLine[0];
  const block = new RegExp(`^${name}\\(\\) \\{[\\s\\S]*?^\\}$`, 'm').exec(script);
  if (!block) throw new Error(`smoke-managed.sh no longer defines ${name}()`);
  return block[0];
}

/** The section, from its banner to the next one. */
const BANNER = '# ---------- one data type ended, one kept, and everything read back (workplan 0179 T10)';
const start = script.indexOf(BANNER);
const section = start < 0 ? '' : script.slice(start, script.indexOf('# ---------- ', start + BANNER.length));

const TENANT = 'b0000000-0000-4000-8000-000000000002';
const PREFIX = 'gate: end and keep';
const LIST = '/calendars/tenant-b-source/openmig-tasks/';
/** Where this product puts the source's task list on the demo destination. */
const COPIES = '/calendars/tenant-b-target/ownpace-demo-tasks/';

/** What a stack does wrong, if anything. Each is one fault. */
interface Fault {
  /** The demo source takes no task. */
  readonly refusesTheTask?: boolean;
  readonly firstPass?: 'never ends' | 'fails';
  /** The run's own task was on the destination already, so nothing was copied. */
  readonly adoptsEverything?: boolean;
  readonly readBack?: 'refused' | 'never ends' | 'fails' | 'misses one' | 'cannot read one' | 'one differs';
  readonly end?: 'refused' | 'answers and does nothing' | 'ends the whole migration';
  readonly keep?: 'refused' | 'answers and does nothing';
  readonly tick?: 'never comes' | 'runs what ended' | 'runs what ended, last' | 'passes over what was kept' | 'passes over the tasks beside it';
  /** *Sync now*, pressed over the run's own task once it has changed in the source. */
  readonly syncNow?: 'refused' | 'never ends' | 'fails';
  /** What goes wrong with that task then. */
  readonly again?: 'the source refuses it' | 'it is not copied' | 'the old answer stays' | 'the press is refused' | 'it is not read again' | 'the export does not name it' | 'the export is refused';
  /** And once it has changed there again, after *Keep copying*. */
  readonly kept?: 'the source refuses it' | 'it is written over' | 'it is not met' | 'its copy is gone' | 'it reads as not checked';
  /** The API does not answer the read of the kept tasks' last pass, before the tick. */
  readonly timeUnread?: boolean;
  /** The mail that a migration is finished: none, for the first alone, or with another subject. */
  readonly finished?: 'mails nobody' | 'is mailed of the first alone' | 'is mailed as something else';
  /** The question, by its own words, the database does not answer. */
  readonly noAnswer?: string;
  /** Jobs of the section that never leave the queue. */
  readonly stuck?: boolean;
  /** What a run before this one left: it died after its presses. */
  readonly leftover?: boolean;
}

/** The state a faulty read-back leaves one copy in, by the fault's name. */
const LEFT_AS: Partial<Record<NonNullable<Fault['readBack']>, string>> = {
  'misses one': 'missing',
  'cannot read one': 'unchecked',
  'one differs': 'differs',
};

interface Migration {
  readonly id: string;
  readonly name: string;
  readonly domains: readonly string[];
  status: string;
  readonly phase: Record<string, string>;
  readonly synced: Record<string, string>;
  /** A pass the start or *Sync now* queued; it runs at the next `sleep`. */
  queued: boolean;
  /** Its passes that met a change on the old side after the switch, by the run's history. */
  met: number;
  aged: boolean;
  /** The data types a pass that is still running takes at the next `sleep`. */
  later: readonly string[];
  /** How often the API was asked for it since it was kept. */
  readsKept: number;
  /** What it wrote on the destination, by its ledger: the path to the source's file name. */
  readonly copied: Map<string, string>;
  /** What it wrote again since everything was last read back. */
  readonly again: Set<string>;
  /** `reading` from the press to the next `sleep`. */
  readBack?: 'reading' | 'done' | 'failed';
  /** Its last pass failed. */
  failed?: boolean;
}

/** The API, the database and the demo Nextcloud, in one server that keeps state. */
function stack(fault: Fault) {
  const migrations = new Map<string, Migration>();
  const connections = new Map<string, string>();
  const source = new Map<string, string>([
    ['openmig-demo-task-1.ics', 'the demo’s'],
    // Not on the destination yet, so the first migration copies it too: one good copy beside a bad one.
    ['openmig-demo-task-2.ics', 'the demo’s'],
  ]);
  // On the destination since before: the account's own, never this section's to remove.
  const target = new Map<string, string>([[`${COPIES}openmig-demo-task-1.ics`, 'there before']]);
  const asked: string[] = [];
  // What the catcher holds. It keeps what earlier runs sent, about migrations that are gone.
  const mails = [{ Subject: 'Ownpace — the migration is finished', about: 'https://app.example.test/mappings/01790000-0000-4000-8000-0000000000ff/finish' }];
  let made = 0;
  let clock = 0;
  const now = () => new Date(Date.UTC(2026, 11, 23, 3, 30, (clock += 1))).toISOString();

  const make = (name: string, domains: readonly string[]): Migration => {
    made += 1;
    const id = `01790000-0000-4000-8000-00000000000${made}`;
    const m: Migration = { id, name, domains, status: 'paused', phase: {}, synced: {}, queued: false, met: 0, aged: false, later: [], readsKept: 0, copied: new Map(), again: new Set() };
    migrations.set(id, m);
    connections.set(`c-${made}-source`, `${name} (source)`);
    connections.set(`c-${made}-target`, `${name} (target)`);
    return m;
  };
  const pass = (m: Migration, domains: readonly string[]) => {
    for (const d of domains) m.synced[d] = now();
    if (!domains.includes('task')) return;
    for (const [file, text] of source) {
      if (fault.adoptsEverything) target.set(COPIES + file, 'there before');
      // Changed in the source, and the copy there is its own: written again,
      // until the data type is past its switch, as one that is kept is.
      if (m.copied.has(COPIES + file) && target.get(COPIES + file) !== text) {
        if (m.phase.task === 'continuous' && fault.kept !== 'it is written over') {
          if (fault.kept !== 'it is not met') m.met += 1;
          if (fault.kept === 'it reads as not checked') m.again.add(COPIES + file);
          continue;
        }
        if (fault.again === 'it is not copied') continue;
        target.set(COPIES + file, text);
        m.again.add(COPIES + file);
      }
      if (target.has(COPIES + file)) continue;
      target.set(COPIES + file, text);
      m.copied.set(COPIES + file, file);
    }
  };
  if (fault.leftover) {
    source.set('openmig-gate-ending-20261222T033000Z-7.ics', 'an earlier run’s');
    const keeps = make(`${PREFIX} (keeps)`, ['task']);
    pass(keeps, ['task']);
    Object.assign(keeps, { status: 'continuous', phase: { task: 'continuous' } });
    Object.assign(make(`${PREFIX} (ends)`, ['calendar', 'task']), { status: 'active', phase: { calendar: 'done', task: 'active' } });
  }

  /** One `sleep` of the script: what was queued runs, and then the tick comes. */
  const sleep = () => {
    for (const m of migrations.values()) {
      if (m.readBack === 'reading' && fault.readBack !== 'never ends') {
        m.readBack = fault.readBack === 'fails' ? 'failed' : 'done';
        if (fault.again !== 'it is not read again') m.again.clear();
      }
      pass(m, m.later);
      m.later = [];
      const running = m.domains.filter((d) => ['active', 'continuous'].includes(m.phase[d] ?? ''));
      // Its first pass, or the one that *Sync now* asked for.
      const goes = m.synced[m.domains[0]!] === undefined ? fault.firstPass : fault.syncNow;
      if (m.queued && goes !== 'never ends') {
        m.queued = false;
        if (goes === 'fails') m.failed = true;
        else pass(m, running);
      }
      if (!m.aged || fault.tick === 'never comes' || !['active', 'continuous'].includes(m.status)) continue;
      m.aged = false;
      if (m.status === 'continuous' && fault.tick === 'passes over what was kept') continue;
      const beside = m.status === 'active' && fault.tick === 'passes over the tasks beside it' ? [] : running;
      pass(m, fault.tick === 'runs what ended' ? m.domains : beside);
      if (fault.tick === 'runs what ended, last') m.later = m.domains.filter((d) => m.phase[d] === 'done');
    }
  };

  /** The questions the section has for the database, each by its own words. */
  const sql = (text: string): string => {
    if (fault.noAnswer && text.includes(fault.noAnswer)) throw new Error('no answer');
    const mine = [...migrations.values()].filter((m) => m.name.startsWith(PREFIX));
    const whose = `WHERE tenant_id = '${TENANT}' AND name LIKE '${PREFIX}%'`;
    if (text === `SELECT id FROM mailbox_mapping ${whose}`) return mine.map((m) => m.id).join('\n');
    if (text === `SELECT id FROM mailbox_mapping ${whose} AND status <> 'paused' AND status <> 'done'`)
      return mine.filter((m) => m.status !== 'paused' && m.status !== 'done').map((m) => m.id).join('\n');
    const scope = /^SELECT domain FROM scope_selection WHERE mapping_id = '([^']+)' AND included$/.exec(text);
    if (scope) return migrations.get(scope[1]!)!.domains.join('\n');
    if (text.startsWith('SELECT count(*) FROM pgboss.job j WHERE j.state IN') && text.includes(whose))
      return String(fault.stuck ? 1 : mine.filter((m) => m.queued || m.readBack === 'reading' || m.later.length > 0).length);
    if (text.startsWith(`SELECT id FROM connection WHERE tenant_id = '${TENANT}' AND display_name LIKE '${PREFIX}%'`))
      return [...connections].filter(([, name]) => name.startsWith(PREFIX)).map(([id]) => id).join('\n');
    if (text.includes('UPDATE run SET started_at = started_at - interval') && text.includes(whose)) {
      for (const m of mine) m.aged = true;
      return '3';
    }
    const met = /^SELECT count\(\*\) FROM run_event WHERE detail->>'changedAfterCutover' = '1' AND run_id IN \(SELECT id FROM run WHERE .* AND mapping_id = '([^']+)'\)$/.exec(text);
    if (met && text.includes(whose)) return String(migrations.get(met[1]!)!.met);
    const one = /^SELECT target_ref->>'id' FROM item WHERE .* AND mapping_id = '([^']+)' AND status = 'copied' AND .* LIKE '%([^%']+)'$/.exec(text);
    if (one) return [...migrations.get(one[1]!)!.copied].filter(([, file]) => file === one[2]).map(([id]) => id).join('\n');
    if (text.startsWith("SELECT target_ref->>'id' FROM item WHERE") && text.includes(whose) && text.endsWith("AND status IN ('copied', 'updated')"))
      return mine.flatMap((m) => [...m.copied.keys()]).join('\n');
    throw new Error(`asked something else: ${text}`);
  };

  const api = (method: string, path: string, forced: boolean, body: Record<string, unknown>): [number, unknown] => {
    if (path === '/api/migrations' && method === 'POST') {
      const m = make(String(body.name), (body.syncConfig as { domains: string[] }).domains);
      return [201, { id: m.id, status: 'paused' }];
    }
    if (path.startsWith('/api/connections/')) return connections.delete(path.split('/')[3]!) ? [200, {}] : [404, { error: 'connection_not_found' }];
    const [, , , id = '', ...rest] = path.split('/');
    const m = migrations.get(id);
    if (!m) return [404, { error: 'migration_not_found' }];
    const door = rest.join('/');
    if (door === '' && method === 'DELETE') {
      migrations.delete(id);
      return [200, { success: true }];
    }
    if (door === '' && m.status === 'continuous') m.readsKept += 1;
    // The first read after *Keep copying* asks its phase, the second its last pass.
    if (door === '' && fault.timeUnread && m.readsKept === 2) return [503, { error: 'unavailable' }];
    if (door === '')
      return [
        200,
        {
          status: m.status,
          domainStatus: m.domains.map((domain) => ({
            domain,
            state: m.failed ? 'failed' : m.queued ? 'in_progress' : 'completed',
            ...(m.synced[domain] ? { lastSyncedAt: m.synced[domain] } : {}),
          })),
          endingChoices: m.domains.map((domain) => ({ domain, phase: m.phase[domain] ?? 'ready', stopped: false, offers: [] })),
        },
      ];
    if (door === 'start') {
      Object.assign(m, { status: 'active', queued: true });
      for (const d of m.domains) m.phase[d] = 'active';
      return [200, { status: 'active', firstRun: { queued: true } }];
    }
    if (door === 'sync') {
      if (fault.syncNow === 'refused') return [409, { error: 'paused' }];
      m.queued = true;
      return [202, { success: true, runId: 'r-1' }];
    }
    if (door === 'confirm') {
      if (fault.readBack === 'refused' || (fault.again === 'the press is refused' && m.readBack === 'done')) return [502, { error: 'confirmation_not_started' }];
      m.readBack = 'reading';
      return [202, { [id]: { started: true } }];
    }
    if (door === 'confirmed-list' || door === 'confirmed-list/export') {
      const wrong = fault.readBack && LEFT_AS[fault.readBack];
      const last = [...m.copied.values()].pop();
      const stateOf = (file: string): string => {
        if (!m.copied.has(COPIES + file)) return 'yours';
        if (wrong && file === last) return wrong;
        return m.again.has(COPIES + file) && fault.again !== 'the old answer stays' ? 'unchecked' : 'verified';
      };
      const states = [...source.keys()].map((file) => ({ file, state: stateOf(file) }));
      const byState = { verified: 0, differs: 0, present: 0, yours: 0, missing: 0, unchecked: 0 } as Record<string, number>;
      for (const { state } of states) byState[state]! += 1;
      // Every item is a row, by the UID its file is named for, in lower case as
      // the CalDAV reader keeps one (`normalizeUid`).
      const rows = states.map(({ file, state }) => ({ state, claim: 'fingerprint', domain: 'task', collection: LIST, naturalKey: file.replace('.ics', '').toLowerCase(), displayName: file, confirmedAt: null }) as ConfirmedRowView);
      if (door === 'confirmed-list/export') {
        if (m.again.size > 0 && fault.again === 'the export is refused') return [500, { error: 'confirmed_export_failed' }];
        // As the product writes it, so a column that moves is seen here.
        return [200, confirmedListCsv(m.again.size > 0 && fault.again === 'the export does not name it' ? rows.slice(0, -1) : rows)];
      }
      return [200, { [id]: { verified: byState.verified, total: source.size, rows: rows.filter(({ state }) => state !== 'verified'), byState, lastPass: { state: m.readBack === 'reading' ? 'running' : (m.readBack ?? 'never-run') } } }];
    }
    const press = /^domains\/(\w+)\/(end|keep)$/.exec(door);
    if (!press) return [404, { error: 'no_such_door' }];
    const [, domain, which] = press as unknown as [string, string, 'end' | 'keep'];
    if (!forced && fault[which] === 'refused') return [409, { error: `${which}_refused`, refused: 'unresolved_failures' }];
    const to = which === 'end' ? 'done' : 'continuous';
    if (forced || fault[which] !== 'answers and does nothing') {
      m.phase[domain] = to;
      if (which === 'end' && fault.end === 'ends the whole migration') for (const d of m.domains) m.phase[d] = 'done';
      const phases = m.domains.map((d) => m.phase[d]);
      const was = m.status;
      m.status = phases.every((p) => p === 'done') ? 'done' : phases.includes('active') ? 'active' : 'continuous';
      if (m.status === 'done' && was !== 'done' && fault.finished !== 'mails nobody' && !(fault.finished === 'is mailed of the first alone' && id.endsWith('2')))
        mails.push({
          Subject: fault.finished === 'is mailed as something else' ? 'Ownpace — a migration stops copying' : 'Ownpace — de migratie is afgerond',
          about: `https://app.example.test/mappings/${id}/finish`,
        });
    }
    return [200, { id, domain, ending: which, changed: true, from: 'active', to, slotsTaken: false }];
  };

  const dav = (method: string, path: string, user: string, text: string): [number, string] => {
    if (user === 'tenant-b-source' && path === LIST && method === 'PROPFIND')
      return [207, [...source.keys()].map((f) => `<d:href>/remote.php/dav${LIST}${f}</d:href>`).join('')];
    const file = path.startsWith(LIST) ? path.slice(LIST.length) : undefined;
    if (user === 'tenant-b-source' && file && method === 'PUT') {
      const there = source.has(file);
      // Full is full: a source that refused the first change refuses the second.
      const refused = there && (fault.again === 'the source refuses it' || (text.includes('changed after it was kept') && fault.kept === 'the source refuses it'));
      if (fault.refusesTheTask || refused) return [507, 'full'];
      source.set(file, text);
      return [there ? 204 : 201, ''];
    }
    if (user === 'tenant-b-source' && file && method === 'DELETE') return source.delete(file) ? [204, ''] : [404, ''];
    const gone = fault.kept === 'its copy is gone' && [...source.values()].some((t) => t.includes('changed after it was kept'));
    if (user === 'tenant-b-target' && method === 'GET') return target.has(path) && !gone ? [200, target.get(path)!] : [404, ''];
    if (user === 'tenant-b-target' && method === 'DELETE') return target.delete(path) ? [204, ''] : [404, ''];
    return [405, ''];
  };

  const answer = (req: IncomingMessage, text: string): [number, string] => {
    const url = req.url ?? '';
    if (url === '/test/sleep') return [200, (sleep(), '')];
    if (url === '/test/sql') return [200, `${sql(text)}\n`];
    if (url.startsWith('/mailpit/api/v1/search?')) {
      const about = new URL(url, 'http://catcher').searchParams.get('query')!;
      return [200, JSON.stringify({ messages: mails.filter((mail) => mail.about.includes(about)).map(({ Subject }) => ({ Subject, To: [] })) })];
    }
    asked.push(`${req.method} ${url.replace('/remote.php/dav', '')}`);
    if (url.startsWith('/remote.php/dav')) {
      const user = Buffer.from((req.headers.authorization ?? '').replace('Basic ', ''), 'base64').toString().split(':')[0]!;
      return dav(req.method!, url.replace('/remote.php/dav', ''), user, text);
    }
    const [path = '', query] = url.split('?');
    const [code, body] = api(req.method!, path, query === 'force=true', text ? (JSON.parse(text) as Record<string, unknown>) : {});
    return [code, typeof body === 'string' ? body : JSON.stringify(body)];
  };
  const server = createServer((req: IncomingMessage, res: ServerResponse) => {
    let text = '';
    req.on('data', (d: Buffer) => (text += d.toString()));
    req.on('end', () => {
      try {
        const [code, body] = answer(req, text);
        res.writeHead(code).end(code === 204 ? undefined : body);
      } catch (error) {
        // A question this stand-in was not built for: said, never left unanswered.
        res.writeHead(500).end(`the stand-in: ${String(error)}`);
      }
    });
  });
  return { server, asked, migrations, connections, source, target };
}

/** Run the section against a stack with `fault`, three polls to a wait and three to the tick. */
async function run(fault: Fault = {}) {
  const { server, asked, migrations, connections, source, target } = stack(fault);
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  const at = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const dir = mkdtempSync(join(tmpdir(), 'smoke-ending-'));
  try {
    const program = [
      'set -uo pipefail',
      'fail=0',
      'SECTION=""',
      'FAIL_REASONS=""',
      `API="${at}"`,
      `NC="${at}"`,
      `MAILPIT="${at}/mailpit"`,
      'APPLY_TOKEN="aaaa.bbbb.cccc"',
      `APPLY_TENANT="${TENANT}"`,
      'TARGET_DAV_USER="tenant-b-target"',
      'TARGET_DAV_PASSWORD="fixture-not-a-password-target"',
      'SMOKE_SOURCE_DAV_PASSWORD="fixture-not-a-password-source"',
      'POLLS=3',
      'SMOKE_TICK_POLLS=3',
      'POLL_SLEEP=2',
      `ARGV="${join(dir, 'argv')}"`,
      ': > "$ARGV"',
      'curl() { printf "%s " "$@" | tr "\\n" " " >> "$ARGV"; echo >> "$ARGV"; command curl "$@"; }',
      'sleep() { command curl -sS "$API/test/sleep"; }',
      // As psql: a question it cannot answer is a failure, not an empty answer.
      'q() { command curl -sSf --data-binary "$1" -H "Content-Type: text/plain" "$API/test/sql"; }',
      /^HREF_EXPR=.*$/m.exec(script)![0],
      defined('looks_like_a_jwt'),
      defined('http'),
      defined('note'),
      defined('fail_at'),
      defined('mail_came'),
      section,
      'echo "fail=$fail"',
      'printf "%s" "$FAIL_REASONS"',
    ].join('\n');
    writeFileSync(join(dir, 'run.sh'), program);
    // `spawn`, not `spawnSync`: the server answers from this process.
    const out = await new Promise<string>((done, failed) => {
      const env: NodeJS.ProcessEnv = { ...process.env };
      for (const name of ['http_proxy', 'https_proxy', 'all_proxy', 'HTTP_PROXY', 'HTTPS_PROXY', 'ALL_PROXY']) delete env[name];
      // A script that hangs is stopped, and its case then fails on what it did not say.
      const child = spawn('bash', [join(dir, 'run.sh')], { stdio: ['ignore', 'pipe', 'pipe'], env, timeout: 30_000 });
      let said = '';
      child.stdout.on('data', (d: Buffer) => (said += d.toString()));
      child.stderr.on('data', (d: Buffer) => (said += d.toString()));
      child.on('error', failed);
      child.on('close', () => done(said));
    });
    const argv = readFileSync(join(dir, 'argv'), 'utf8').split('\n').filter(Boolean);
    const left = { migrations: [...migrations.values()].map((m) => m.name), connections: [...connections.values()], source: [...source.keys()], target: [...target.keys()] };
    return { out, asked, argv, left, fail: !out.includes('fail=0') };
  } finally {
    server.closeAllConnections();
    await new Promise<void>((done) => server.close(() => done()));
    rmSync(dir, { recursive: true, force: true });
  }
}

/** Everything the section added is gone, and what was there before is there. */
const NOTHING_OF_ITS_OWN = {
  migrations: [],
  connections: [],
  source: ['openmig-demo-task-1.ics', 'openmig-demo-task-2.ics'],
  target: [`${COPIES}openmig-demo-task-1.ics`],
};

describe('the gate ends one data type, keeps another, and reads everything back (0179 T10)', () => {
  it('found the section, so the rest of this file is not vacuous', () => {
    expect(section).toContain('note "one data type ended, one kept, and everything read back (0179 T10)"');
    expect(section.length).toBeGreaterThan(5000);
  });

  it('passes against a stack that does what its routes say, and leaves nothing of its own', async () => {
    const { out, left, fail } = await run();
    expect(fail, out).toBe(false);
    for (const said of [
      "(keeps) made its first pass, and the run's own task is on the destination",
      'read everything back: done, 2 of 3 verified, 1 there before, 0 missing',
      'End for the calendar: it ended, and the migration goes on with its tasks',
      'Keep copying for the tasks: they are in the lane that goes on',
      'the tick ran the kept tasks again, and the tasks beside the ended calendar',
      'and the calendar that ended did not run: its last pass is still the one before End',
      "the run's own task was copied again, so it reads Not checked: verified were 2, and now 1",
      'and once everything is read back again it is verified, and verified are 2',
      "the tick's pass met it and overwrote nothing, and it reads 'verified 2' as before",
      "the copies, the two migrations, their accounts and the run's task are taken back",
      'its organisation was told that migration 01790000-0000-4000-8000-000000000001 is finished',
      'its organisation was told that migration 01790000-0000-4000-8000-000000000002 is finished',
    ]) {
      expect(out).toContain(said);
    }
    expect(left).toEqual(NOTHING_OF_ITS_OWN);
  });

  it('presses the routes a person presses, on migrations of its own', async () => {
    const { asked } = await run();
    const presses = asked.filter((a) => /\/(start|sync|confirm|end|keep)$/.test(a)).map((a) => a.replace(/0179[0-9a-f-]+/, (id) => `m${id.slice(-1)}`));
    expect(presses).toEqual([
      'POST /api/migrations/m1/start',
      'POST /api/migrations/m2/start',
      'POST /api/migrations/m1/confirm',
      'POST /api/migrations/m1/sync',
      'POST /api/migrations/m1/confirm',
      'POST /api/migrations/m2/domains/calendar/end',
      'POST /api/migrations/m1/domains/task/keep',
    ]);
  });

  it('keeps the two accounts’ passwords off the command lines that read and write them', async () => {
    const { argv, out } = await run();
    const own = argv.filter((a) => a.includes('/remote.php/dav/'));
    expect(own.length).toBeGreaterThan(4); // vacuity: they were written down
    expect(own.join('\n')).not.toContain('fixture-not-a-password');
    expect(out).not.toContain('fixture-not-a-password');
  });

  it.each<[string, Fault, string]>([
    ['the source takes no task', { refusesTheTask: true }, "putting this run's task in the demo source's list answered 507"],
    ['the first pass never ends', { firstPass: 'never ends' }, "waited 6s for the first pass over the tasks of (keeps): the last one's time still reads 'none'"],
    ['the first pass fails', { firstPass: 'fails' }, 'the first pass over the tasks of (keeps): that pass failed'],
    ['nothing was copied', { adoptsEverything: true }, "the run's own task: the ledger names 'no copy'"],
    ['the read-back does not start', { readBack: 'refused' }, 'Read everything back answered 502'],
    ['the read-back never ends', { readBack: 'never ends' }, "waited 6s for the read-back of (keeps) to say it is done: HTTP 200, it says 'running'"],
    ['the read-back fails', { readBack: 'fails' }, "for the read-back of (keeps) to say it is done: HTTP 200, it says 'failed'"],
    ['a copy is missing', { readBack: 'misses one' }, 'read everything back: done, 1 of 3 verified, 1 there before, 1 missing'],
    ['a copy could not be read', { readBack: 'cannot read one' }, '"unchecked":1'],
    ['a copy differs', { readBack: 'one differs' }, '"differs":1'],
    ['End is refused', { end: 'refused' }, "End for the calendar answered '409 unresolved_failures'"],
    ['End answers and does nothing', { end: 'answers and does nothing' }, "the migration then says 'active active, active active'"],
    ['End ends the whole migration', { end: 'ends the whole migration' }, "the migration then says 'done done, done done'"],
    ['Keep is refused', { keep: 'refused' }, "Keep copying for the tasks answered '409 unresolved_failures'"],
    ['Keep answers and does nothing', { keep: 'answers and does nothing' }, "the migration then says 'active active'"],
    ['the tick never comes', { tick: 'never comes' }, 'waited 6s for the tick to run the kept tasks again'],
    ['the tick passes over what was kept', { tick: 'passes over what was kept' }, 'waited 6s for the tick to run the kept tasks again'],
    ['the tick runs what ended', { tick: 'runs what ended' }, 'the calendar that ended: its last pass was'],
    ['the tick runs what ended after the rest', { tick: 'runs what ended, last' }, 'the calendar that ended: its last pass was'],
    ['the tick does not come to the other', { tick: 'passes over the tasks beside it' }, 'waited 6s for the tick to run the tasks beside the ended calendar'],
    // The old time unread, any time at all would pass for a new one.
    ['the last pass before the tick cannot be read', { timeUnread: true, tick: 'passes over what was kept' }, "the tick to run the kept tasks again: the last one's time could not be read"],
    ['the source does not take the change', { again: 'the source refuses it' }, "changing this run's task in the demo source's list answered 507"],
    ['Sync now is refused', { syncNow: 'refused' }, 'Sync now for (keeps) answered 409'],
    ['the pass that Sync now asked for never ends', { syncNow: 'never ends' }, 'waited 6s for the pass that Sync now asked for'],
    ['the pass that Sync now asked for fails', { syncNow: 'fails' }, 'the pass that Sync now asked for: that pass failed'],
    ['a change in the source is not copied', { again: 'it is not copied' }, "for the run's own task, without the change made in the source"],
    ['an answer about the copy before still counts', { again: 'the old answer stays' }, "after the run's own task was copied again: 'verified 2' (expected 'unchecked 1')"],
    ['what is confirmed does not name the task', { again: 'the export does not name it' }, "after the run's own task was copied again: 'not named 1' (expected 'unchecked 1')"],
    ['what is confirmed cannot be read', { again: 'the export is refused' }, "after the run's own task was copied again: 'unread (HTTP 500)'"],
    ['a second read-back does not start', { again: 'the press is refused' }, 'Read everything back, asked again, answered 502; after 0s'],
    ['a second read-back does not read what was copied again', { again: 'it is not read again' }, "asked again, answered 202; after 6s it says 'unchecked 1' of the run's own task (expected 'verified 2')"],
    ['the last runs cannot be dated back', { noAnswer: 'UPDATE run SET started_at' }, "the two migrations' last runs could not be dated back"],
    ['the source does not take the change after Keep copying', { kept: 'the source refuses it' }, "in the demo source's list, after Keep copying, answered 507"],
    ['a change after Keep copying is written over the copy', { kept: 'it is written over' }, "the copy of the run's own task has the change made in the source after Keep copying"],
    ['no pass over what is kept says that it met the change', { kept: 'it is not met' }, 'the passes over (keeps) that say they met it: 0 (expected 1)'],
    ['the history of the passes cannot be read', { noAnswer: 'FROM run_event' }, 'the passes over (keeps) that say they met it: unread (expected 1)'],
    ['the copy of what is kept is gone after the tick', { kept: 'its copy is gone' }, "the destination answered 404 for the copy of the run's own task, after the tick"],
    ['what is confirmed changes though nothing wrote the copy', { kept: 'it reads as not checked' }, "was 'verified 2' and is 'unchecked 1', and nothing wrote its copy"],
    ['a finished migration is mailed to nobody', { finished: 'mails nobody' }, 'nobody was told that migration 01790000-0000-4000-8000-000000000001 is finished: no such mail within 20s.'],
    ['one of the two is mailed to nobody', { finished: 'is mailed of the first alone' }, 'nobody was told that migration 01790000-0000-4000-8000-000000000002 is finished: no such mail within 20s.'],
    ['its mail is about something else', { finished: 'is mailed as something else' }, 'nobody was told that migration 01790000-0000-4000-8000-000000000001 is finished: no such mail within 20s.'],
  ])('fails when %s, says so, and takes back what is its own', async (_what, fault, said) => {
    const { out, left, fail } = await run(fault);
    expect(fail, out).toBe(true);
    expect(out).toContain(said);
    if (fault.firstPass === 'never ends' || fault.readBack === 'never ends' || fault.syncNow === 'never ends') {
      // A job still on its way keeps its migration: the next run takes it back.
      expect(left.migrations.length).toBeGreaterThan(0);
    } else if (fault.adoptsEverything) {
      // What it did not write is not its own to remove.
      expect({ ...left, target: left.target.slice(0, 1) }).toEqual(NOTHING_OF_ITS_OWN);
      expect(left.target).toHaveLength(3);
    } else {
      expect(left, out).toEqual(NOTHING_OF_ITS_OWN);
    }
  });

  it('gives one reason for a change the source refused: no look for a copy of it, and no second try', async () => {
    const { out, asked } = await run({ again: 'the source refuses it' });
    expect(out.match(/^ {2}- .*\(line \d+\): .*$/gm), out).toEqual([expect.stringContaining("this run's own task could not be changed in the demo source")]);
    expect(asked.filter((a) => /\/(sync|confirm)$/.test(a))).toHaveLength(1);
  });

  it('does not take a migration away from under a job of its own, and says what it waited for', async () => {
    const { out, left, fail } = await run({ stuck: true });
    expect(fail).toBe(true);
    expect(out).toContain("waited 6s for the jobs of this section's migrations to end: 1 still running or queued");
    expect(left.migrations.length).toBeGreaterThan(0);
  });

  it.each<[string, string]>([
    ['the migrations that still run', "AND status <> 'paused' AND status <> 'done'"],
    ['their data types', 'FROM scope_selection'],
    ['the jobs', 'FROM pgboss.job'],
    ['the copies', "AND status IN ('copied', 'updated')"],
    ['the accounts', 'FROM connection'],
  ])('says so when the list of %s cannot be read, and never takes it for an empty one', async (_what, noAnswer) => {
    const { out, asked, left, fail } = await run({ leftover: true, noAnswer });
    expect(fail).toBe(true);
    expect(out).toContain('the database did not answer: SELECT ');
    expect(out).toContain('what an earlier run of this section left could not be taken back');
    // A copy whose migration is gone is one nothing can find again.
    if (noAnswer !== 'FROM connection') expect(asked.filter((a) => a.startsWith('DELETE /api/migrations/'))).toEqual([]);
    expect(left.connections.length).toBeGreaterThan(0);
  });

  it("takes back what a run that died left, before it begins: ended, its copies, its rows, its task", async () => {
    const { out, asked, left, fail } = await run({ leftover: true });
    expect(fail, out).toBe(false);
    expect(asked.slice(0, asked.findIndex((a) => a.startsWith('PUT ')))).toEqual([
      'POST /api/migrations/01790000-0000-4000-8000-000000000001/domains/task/end?force=true',
      'POST /api/migrations/01790000-0000-4000-8000-000000000002/domains/calendar/end?force=true',
      'POST /api/migrations/01790000-0000-4000-8000-000000000002/domains/task/end?force=true',
      `DELETE ${COPIES}openmig-demo-task-2.ics`,
      `DELETE ${COPIES}openmig-gate-ending-20261222T033000Z-7.ics`,
      'DELETE /api/migrations/01790000-0000-4000-8000-000000000001',
      'DELETE /api/migrations/01790000-0000-4000-8000-000000000002',
      'DELETE /api/connections/c-1-source',
      'DELETE /api/connections/c-1-target',
      'DELETE /api/connections/c-2-source',
      'DELETE /api/connections/c-2-target',
      `PROPFIND ${LIST}`,
      `DELETE ${LIST}openmig-gate-ending-20261222T033000Z-7.ics`,
    ]);
    expect(left).toEqual(NOTHING_OF_ITS_OWN);
  });
});
