// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A REFUSAL ON THE APPLIANCE, IN THE ONE SHAPE (workplan 0182 T4), on the real
 * appliance over PGlite.
 *
 * The appliance answers a refusal as the managed API does (the owner's D6 (a),
 * 2026-12-01): `error`, a code a program matches, never a sentence or the
 * status's own name; `message`, the sentence; `messageNl`, its Dutch where the
 * appliance has it; and a door's own fields beside them. Where `error` held
 * the only sentence, that sentence is `message`, with a capital and a full
 * stop; a `hint` follows it there; a `reason` is `message` now. The codes are
 * the API's for the same refusal where it has one (0182 T3).
 *
 * This holds the refusals no other test of a door reads, each whole, so a
 * stray `reason` or `hint` fails it. The mapping reads calendars from a host
 * that cannot resolve, and its schedule never fires; its password is set, so
 * the apply presses open its target (which reaches out to nothing until it
 * removes something) and are answered by their gates. A second one reads the
 * mailbox of whoever signed in at Microsoft, and so states none.
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  AN_ENDED_MIGRATION_IS_NOT_STARTED,
  DELETION_CONFIRMATIONS,
  DISCOVERY_DOMAINS,
  FAILURE_CATEGORIES,
  NO_SUCH_MIGRATION_HERE,
} from '@openmig/shared';
import { start, type SelfhostHandle } from './index.ts';

const TENANT = '00000000-0000-4000-8000-000000001824';
const MAPPING = '01820004-0000-4000-8000-000000000001';
/** One that states neither a mailbox nor the name of an account. */
const OF_ME = '01820004-0000-4000-8000-000000000002';
/** A mapping the config directory does not carry. */
const NOWHERE = '01820004-0000-4000-8000-0000000000ff';
const HASH = 'a'.repeat(64);

const tempDirs: string[] = [];
let handle: SelfhostHandle;
let base: string;
const PASSWORD_VAR = 'OPENMIG_TEST_REFUSAL_PASSWORD';

beforeAll(async () => {
  process.env[PASSWORD_VAR] = 'not-a-real-password';
  const cfg = mkdtempSync(join(tmpdir(), 'ownpace-refusal-cfg-'));
  const data = mkdtempSync(join(tmpdir(), 'ownpace-refusal-db-'));
  tempDirs.push(cfg, data);
  const dav = {
    type: 'caldav',
    url: 'https://dav.example.invalid/remote.php/dav',
    user: 'nobody',
    auth: { kind: 'login', passwordFromEnv: PASSWORD_VAR },
  };
  writeFileSync(
    join(cfg, 'mapping.json'),
    JSON.stringify({
      tenantId: TENANT,
      mappingId: MAPPING,
      schedule: { cron: '0 5 31 2 *' }, // 31 February: valid, never fires.
      source: dav,
      target: dav,
      domains: { calendar: { enabled: true, source: dav, target: dav } },
    }),
  );
  const me = { type: 'graph-mail', tenantId: 'common' };
  writeFileSync(
    join(cfg, 'of-me.json'),
    JSON.stringify({
      tenantId: TENANT,
      mappingId: OF_ME,
      schedule: { cron: '0 5 31 2 *' },
      source: me,
      target: {
        type: 'jmap',
        baseUrl: 'https://jmap.example.invalid',
        user: 'nobody',
        auth: { kind: 'basic', passwordFromEnv: PASSWORD_VAR },
      },
      domains: {},
    }),
  );
  handle = await start({ persistence: 'pglite', pgliteDataDir: data, configDir: cfg, port: 0, host: '127.0.0.1' });
  base = `http://127.0.0.1:${handle.port}`;
}, 120_000);

afterAll(async () => {
  await handle?.stop();
  delete process.env[PASSWORD_VAR];
  for (const dir of tempDirs) rmSync(dir, { recursive: true, force: true });
});

/** One request, its status, its headers and its body read as JSON. */
async function ask(
  method: string,
  path: string,
  body?: unknown,
): Promise<{ status: number; headers: Headers; json: Record<string, unknown> }> {
  const res = await fetch(`${base}${path}`, {
    method,
    ...(body === undefined ? {} : { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }),
  });
  return { status: res.status, headers: res.headers, json: (await res.json()) as Record<string, unknown> };
}

describe('a refusal on the appliance, in the one shape (0182 T4)', () => {
  it('says a mapping the config directory does not carry under the API\'s code, at every door that names one', async () => {
    const doors: ReadonlyArray<readonly [string, string, unknown?]> = [
      ['GET', `/mappings/${NOWHERE}/finish/addresses`],
      ['POST', `/mappings/${NOWHERE}/finish/mx-check`],
      ['GET', `/mappings/${NOWHERE}/sharing`],
      ['POST', `/mappings/${NOWHERE}/sharing/rescan`],
      ['POST', `/mappings/${NOWHERE}/sharing/g1/decision`, { action: 'done' }],
      ['POST', `/mappings/${NOWHERE}/sharing/apply-all`, {}],
      ['POST', `/mappings/${NOWHERE}/sharing/apply-folder`, { parentKey: 'F' }],
      ['POST', `/mappings/${NOWHERE}/sharing/announce`, { note: 'Here.' }],
      ['GET', `/permissions/report?mappingId=${NOWHERE}`],
      ['GET', `/mappings/${NOWHERE}/completion-report`],
      ['GET', `/mappings/${NOWHERE}/apply-deletions`],
      ['POST', `/mappings/${NOWHERE}/deletions/${HASH}/keep`],
      ['POST', `/mappings/${NOWHERE}/deletions/${HASH}/apply`],
      ['POST', `/mappings/${NOWHERE}/moves/${HASH}/apply`],
      ['POST', `/mappings/${NOWHERE}/moves/${HASH}/keep`],
      ['POST', `/mappings/${NOWHERE}/failures`, { action: 'retry', domain: 'calendar' }],
      ['POST', `/mappings/${NOWHERE}/failures/${HASH}/retry`],
      ['GET', `/mappings/${NOWHERE}/runs`],
      ['POST', `/mappings/${NOWHERE}/domains/calendar/stop`],
      ['POST', `/mappings/${NOWHERE}/domains/calendar/end`],
      ['PUT', `/mappings/${NOWHERE}`, { status: 'continuous' }],
      ['GET', `/mappings/${NOWHERE}/destination-space`],
      ['POST', `/mappings/${NOWHERE}/start`],
      ['POST', `/mappings/${NOWHERE}/finish`],
      ['POST', `/mappings/${NOWHERE}/run`],
    ];
    for (const [method, path, body] of doors) {
      const res = await ask(method, path, body);
      expect({ door: `${method} ${path}`, status: res.status, json: res.json }).toEqual({
        door: `${method} ${path}`,
        status: 404,
        json: { error: 'migration_not_found', message: NO_SUCH_MIGRATION_HERE.en, messageNl: NO_SUCH_MIGRATION_HERE.nl },
      });
    }
  });

  it("says the setup checklist's two refusals in `message`", async () => {
    const state = await ask('PUT', '/setup/source/gmail/some-step', { state: 'maybe' });
    expect(state.status).toBe(400);
    expect(state.json).toEqual({ error: 'invalid_body', message: "Send { state } — one of 'open', 'done' or 'skipped'." });

    const step = await ask('PUT', '/setup/source/gmail/no-such-step', { state: 'done' });
    expect(step.status).toBe(404);
    expect(step.json).toEqual({ error: 'unknown_step', message: "'no-such-step' is not a setup step for the source 'gmail'." });
  });

  it("says the MX check's pace in a sentence, beside `retryAfterMs` and `Retry-After`", async () => {
    // This mapping's source is no mailbox, so the first check answers at once.
    expect((await ask('POST', `/mappings/${MAPPING}/finish/mx-check`)).status).toBe(200);
    const paced = await ask('POST', `/mappings/${MAPPING}/finish/mx-check`);
    expect(paced.status).toBe(429);
    expect(paced.json).toEqual({
      error: 'mx_check_paced',
      message: 'Checked a moment ago; try again in a few seconds.',
      retryAfterMs: expect.any(Number),
    });
    expect(Number(paced.headers.get('retry-after'))).toBeGreaterThan(0);
  });

  it("says the sharing doors' refusals in `message`, under the API's codes", async () => {
    const action = await ask('POST', `/mappings/${MAPPING}/sharing/g1/decision`, { action: 'nope' });
    expect(action.status).toBe(400);
    expect(action.json).toEqual({
      error: 'unknown_action',
      message: "Unknown action. A sharing row can be applied ('apply'), ticked off as done by hand ('done'), or skipped ('skip').",
    });

    // What is sent beside it is text, or it is refused before any row is looked for (0178 T7).
    for (const [name, value] of [['grantee', ['a@example.invalid']], ['reason', { nl: 'ja' }]] as const) {
      const sent = await ask('POST', `/mappings/${MAPPING}/sharing/g1/decision`, { action: 'apply', [name]: value });
      expect(sent.status).toBe(400);
      expect(sent.json).toEqual({
        error: 'invalid_body',
        message: `Send \`${name}\` as text, or leave it out. Nothing was changed.`,
      });
    }

    // A row this migration does not hold: `not_found` was the 404's own name.
    const row = await ask('POST', `/mappings/${MAPPING}/sharing/g1/decision`, { action: 'done' });
    expect(row.status).toBe(404);
    expect(row.json).toEqual({
      error: 'share_not_found',
      message: 'This row is no longer on the list. Refresh the page.',
      messageNl: 'Deze regel staat niet meer in de lijst. Ververs de pagina.',
    });

    const parentKey = await ask('POST', `/mappings/${MAPPING}/sharing/apply-folder`, {});
    expect(parentKey.status).toBe(400);
    expect(parentKey.json).toEqual({
      error: 'parent_key_required',
      message: 'Name the container to apply, as `parentKey` — the id the sharing rows carry.',
    });

    const folder = await ask('POST', `/mappings/${MAPPING}/sharing/apply-folder`, { parentKey: 'F' });
    expect(folder.status).toBe(404);
    expect(folder.json).toEqual({
      error: 'no_such_folder',
      message: 'This folder is no longer on the list as it was. Refresh the page.',
      messageNl: 'Deze map staat niet meer zo in de lijst. Ververs de pagina.',
    });

    const note = await ask('POST', `/mappings/${MAPPING}/sharing/announce`, { note: '  ' });
    expect(note.status).toBe(400);
    expect(note.json).toEqual({
      error: 'note_required',
      message:
        'The announcement must say where things live now — write one or two sentences with the new location. ' +
        'The product cannot know where a by-hand share landed.',
    });
  });

  it('refuses neither the sharing nor the report of a mapping that states no mailbox (2027-01-01)', async () => {
    const rescan = await ask('POST', `/mappings/${OF_ME}/sharing/rescan`);
    expect(rescan.status).toBe(200);
    const report = await fetch(`${base}/permissions/report?mappingId=${OF_ME}`);
    expect(report.status).toBe(200);
    expect(await report.text()).toContain(`**Migration:** ${OF_ME}`);
  });

  it("says the queues' refusals: an item that is not there, and a group decision that names no group", async () => {
    const deletion = await ask('POST', `/mappings/${MAPPING}/deletions/${HASH}/keep`);
    expect(deletion.status).toBe(404);
    expect(deletion.json).toEqual({
      error: 'deletion_not_found',
      message:
        'No confirmed, open disappearance under that natural key. It may have reappeared on the source, already ' +
        `been acknowledged, or — for an inferred deletion — not yet been missing for ${DELETION_CONFIRMATIONS} ` +
        'consecutive scans.',
    });

    const move = await ask('POST', `/mappings/${MAPPING}/moves/${HASH}/keep`);
    expect(move.status).toBe(404);
    expect(move.json).toEqual({
      error: 'move_not_found',
      message:
        'No open move under that natural key. It may have been moved back on the source, or already been ' +
        'decided: kept, or its old copy removed.',
    });

    const failure = await ask('POST', `/mappings/${MAPPING}/failures/${HASH}/retry`);
    expect(failure.status).toBe(404);
    expect(failure.json).toEqual({
      error: 'failure_not_found',
      message: 'No unresolved failure under that natural key. It may have succeeded on a later pass, or already been retried or accepted.',
    });

    // The two apply presses: the gates' `not_found` was the 404's own name.
    for (const queue of ['deletions', 'moves']) {
      const applied = await ask('POST', `/mappings/${MAPPING}/${queue}/${HASH}/apply`);
      expect({ queue, status: applied.status, json: applied.json }).toEqual({
        queue,
        status: 404,
        json: {
          error: 'item_not_found',
          message: "No migrated item under that natural key in any of this mapping's enabled domains.",
        },
      });
    }

    const group = (body: unknown) => ask('POST', `/mappings/${MAPPING}/failures`, body);
    expect(await group({ action: 'nope' })).toMatchObject({
      status: 400,
      json: { error: 'unknown_action', message: "Unknown action 'nope'. A group of failed items can be retried or accepted." },
    });
    expect(await group({ action: 'retry', domain: 'photos' })).toMatchObject({
      status: 400,
      json: { error: 'unknown_domain', message: `Unknown domain 'photos'. One of ${DISCOVERY_DOMAINS.join(', ')}.` },
    });
    expect(await group({ action: 'retry', category: 'nope' })).toMatchObject({
      status: 400,
      json: { error: 'unknown_category', message: `Unknown category 'nope'. One of ${FAILURE_CATEGORIES.join(', ')}.` },
    });
    const all = await group({ action: 'retry' });
    expect(all.status).toBe(400);
    expect(all.json).toEqual({
      error: 'match_required',
      message:
        'A group decision has to say WHICH failures it is for. Send a domain, a category, an errorContains ' +
        'substring, the naturalKeyHashes of the items, or any combination. The queue holds refusals that will ' +
        'not change on a retry, so "all of them" is almost never the intent.',
    });
  });

  it('says Sync now and Start refused for a finished migration, each under its code', async () => {
    expect((await ask('POST', `/mappings/${MAPPING}/start`)).status).toBe(200);
    expect((await ask('POST', `/mappings/${MAPPING}/finish`)).status).toBe(200);

    const run = await ask('POST', `/mappings/${MAPPING}/run`);
    expect(run.status).toBe(409);
    expect(run.json).toEqual({
      error: 'not_running',
      message:
        "Mapping is 'done', which does not run passes. A finished mapping has stopped syncing; a continuous one " +
        'keeps going, and this one is not.',
    });

    const again = await ask('POST', `/mappings/${MAPPING}/start`);
    expect(again.status).toBe(409);
    expect(again.json).toEqual({
      error: 'after_cutover',
      message: AN_ENDED_MIGRATION_IS_NOT_STARTED.en,
      messageNl: AN_ENDED_MIGRATION_IS_NOT_STARTED.nl,
    });
  });
});
