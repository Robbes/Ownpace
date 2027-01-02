// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * STARTING OVER, IN THE BOOKS (workplan 0190 T2, 2027-01-02). The cases, written once and run twice: on PGlite in
 * `a-draft-again.unit.test.ts`, which every pull request runs, and on a real PostgreSQL in `a-draft-again.integration.test.ts`. An appliance
 * has either of them.
 *
 * Three migrations are there, and only one of them starts over: another one of the same organisation, and one of another organisation, have
 * the same rows in every table, and not one of theirs may change. What becomes of every table that says of which migration a row is, is
 * in `WHAT_BECOMES_OF`, and a table that is added later is asked for here.
 *
 * All of it as `app_user`, under row security. And once more on the handle that a pass of the hosted edition has, where every statement is a
 * transaction of its own: what has to be one transaction is so there as well.
 */

import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import {
  asMappingId,
  asTenantId,
  beforeItStartedOverKey,
  bytesToCopyAgain,
  CHECKS_TAKEN_BACK_KEY,
  discardedScanCursorKey,
  FILES_WERE_SWITCHED_BACK_KEY,
  keywordCursorKey,
  MESSAGE_IDS_OF_SEVERAL_KEY,
  OLD_COPIES_ORDERED_KEY,
  ownCursorKey,
  sharedPlaceKey,
  STARTED_OVER_KEY,
  START_OVER_NAMES_KEY,
  START_OVER_ORDERED_KEY,
  START_OVER_REMOVED_KEY,
  windowCursorKey,
  windowRecordKey,
  DISCOVERY_DOMAINS,
  stopStartOver,
  type DiscoveryDomain,
  type MappingId,
  type TenantId,
} from '@openmig/shared';
import { PgCursorStore } from '../cursor-store.ts';
import { CutoverStore } from '../cutover-store.ts';
import type { PgDatabase } from '../db-types.ts';
import { PgLedger } from '../ledger.ts';
import { askBeforeItRuns, isBeforeEverySwitch, startOverOf } from '../nothing-runs-while-it-starts-over.ts';

const P = '0190b00c-e29b-41d4-a716-4466554400';
export const ORGANISATION = asTenantId(`${P}01`);
const ANOTHER = asTenantId(`${P}02`);
export const MINE = asMappingId(`${P}31`);
/** Another migration of the same organisation, and one of another. */
const BESIDE = asMappingId(`${P}32`);
const THEIRS = asMappingId(`${P}33`);

export interface BooksUnderTest {
  /** As the owner of the tables, past row security: to write what was there, and to read all of it back. */
  readonly sql: (text: string, params?: unknown[]) => Promise<Array<Record<string, unknown>>>;
  /** As `app_user`, for one organisation. */
  readonly as: <T>(tenant: TenantId, run: (db: PgDatabase) => Promise<T>) => Promise<T>;
  /** Whether the managed chain is on it as well. */
  readonly managedToo?: boolean;
}

/** What becomes of a table's rows of a migration when the kinds that start over are all it has, and why. */
const WHAT_BECOMES_OF: Readonly<Record<string, string>> = {
  item: 'goes: §3 of the plan. What its owner had removed stays, or it would come again',
  cursor: 'goes: everything is listed from its beginning. What is no place that was reached stays (STAYS_WHEN_ALL_STARTS_OVER)',
  sync_checkpoint: 'goes: a place that was reached. Nothing writes it',
  place_made: 'goes: what is left of them was not empty, or its removal was refused, and the next start finds it there',
  apply_receipt: 'goes with its row',
  share_grant: 'goes: the next reading makes them anew, all open',
  migration_discovery: 'goes: what the old account has is counted afresh before a start',
  migration_status: 'back to not started',
  verification_run: 'goes: a check of an account that was emptied',
  verification: 'goes, as its check does. Nothing writes it',
  decision: 'goes while it waits for an answer. Answered, it stays as a record',
  cutover_state: 'a switch that was prepared or approved fails. One that was carried out or rolled back stays',
  cutover_event: 'stays, and says why it failed',
  cutover: 'stays. Nothing writes it',
  path_lifecycle: 'stays: the place in the plan, kept as for any paused migration',
  scope_selection: 'stays: what its owner chose to copy',
  collection_mapping: 'stays: a setting. Nothing writes it',
  backup_target: 'stays: a setting. Nothing writes it',
  mapping_link: 'stays: a link that somebody was given opens the migration still',
  correspondent_list: 'stays: the list of who writes is read from the old account',
  correspondent: 'stays, with its list',
  run: 'stays: the bill counts it. A read-back among them counts for nothing (CHECKS_TAKEN_BACK_KEY)',
  app_event: 'stays: the log',
  // The managed chain's. The ledger knows none of them, for an appliance has none.
  migration_cadence_said: 'stays: it has from which day it was counted, so a step after the new first copy is news again',
  migration_visit: 'stays: when somebody last looked',
  person_migration: 'stays: whose migration it is',
};

const ALL: readonly DiscoveryDomain[] = DISCOVERY_DOMAINS;
const REMOVED_AT = '2026-12-01T10:00:00.000Z';

export function startingOver({ sql, as, managedToo = false }: BooksUnderTest): void {
  const ledger = <T>(run: (l: PgLedger) => Promise<T>): Promise<T> => as(ORGANISATION, (db) => run(new PgLedger(db)));

  /** An item, with what a case needs of it. */
  async function put(mapping: MappingId, domain: DiscoveryDomain, key: string, more: Record<string, unknown> = {}): Promise<void> {
    const values: Record<string, unknown> = {
      tenant_id: mapping === THEIRS ? ANOTHER : ORGANISATION,
      mapping_id: mapping,
      domain,
      item_type: domain === 'email' ? 'mail' : domain,
      collection: 'A',
      natural_key: key,
      natural_key_hash: key,
      status: 'copied',
      target_ref: JSON.stringify({ id: `there/${key}` }),
      target_version: 'v1',
      size_bytes: 10,
      ...more,
    };
    const columns = Object.keys(values);
    await sql(`INSERT INTO item (${columns.join(', ')}) VALUES (${columns.map((_, i) => `$${i + 1}`).join(', ')})`, Object.values(values));
  }
  const keys = async (mapping: MappingId = MINE): Promise<string[]> =>
    (await sql(`SELECT domain || ' ' || natural_key_hash AS k FROM item WHERE mapping_id = $1 ORDER BY 1`, [mapping])).map(({ k }) => k as string);
  const cursorKeys = async (mapping: MappingId = MINE): Promise<string[]> =>
    (await sql(`SELECT folder_path AS k FROM cursor WHERE mapping_id = $1`, [mapping])).map(({ k }) => k as string).sort();
  const setCursor = (mapping: MappingId, key: string, value = '7') =>
    sql(`INSERT INTO cursor (tenant_id, mapping_id, folder_path, cursor_value) VALUES ($1,$2,$3,$4)`, [mapping === THEIRS ? ANOTHER : ORGANISATION, mapping, key, value]);
  const count = async (table: string, mapping: MappingId = MINE): Promise<number> =>
    Number((await sql(`SELECT count(*)::int AS n FROM ${table} WHERE mapping_id = $1`, [mapping]))[0]!.n);

  /** Not the views of the managed chain: they have a migration in them, and no rows of their own. */
  const tables = async (): Promise<string[]> =>
    (await sql(`SELECT c.table_name AS t FROM information_schema.columns c JOIN information_schema.tables t USING (table_schema, table_name)
                 WHERE c.table_schema = 'public' AND c.column_name = 'mapping_id' AND t.table_type = 'BASE TABLE' ORDER BY 1`)).map(({ t }) => t as string);
  /** Everything that is written of the other two migrations, in every table. */
  const ofTheOthers = async (): Promise<Record<string, unknown>> => {
    const all: Record<string, unknown> = {};
    for (const table of await tables()) {
      all[table] = await sql(`SELECT to_jsonb(one)::text AS r FROM ${table} AS one WHERE mapping_id = ANY($1::uuid[]) ORDER BY 1`, [[BESIDE, THEIRS]]);
    }
    return all;
  };

  /** One of everything that a migration can have, for both mail and files. */
  async function everything(mapping: MappingId): Promise<void> {
    const tenant = mapping === THEIRS ? ANOTHER : ORGANISATION;
    const of = [tenant, mapping];
    for (const domain of ['email', 'file'] as const) {
      await put(mapping, domain, `${domain}-1`, { confirmed_answer: 'match', confirmed_at: REMOVED_AT });
      await sql(`INSERT INTO migration_status (tenant_id, mapping_id, domain, state, started_at, completed_at, first_completed_at, last_pass_metrics) VALUES ($1,$2,$3,'completed',now(),now(),now(),'{"wallMs":5}'::jsonb)`, [...of, domain]);
      await sql(`INSERT INTO migration_discovery (tenant_id, mapping_id, domain, items) VALUES ($1,$2,$3,5)`, [...of, domain]);
      await sql(`INSERT INTO verification (tenant_id, mapping_id, domain, status) VALUES ($1,$2,$3,'pass')`, [...of, domain]);
      await sql(`INSERT INTO place_made (tenant_id, mapping_id, domain, target_id, name, depth) VALUES ($1,$2,$3,'there/A','A',0)`, [...of, domain]);
      await sql(`INSERT INTO apply_receipt (tenant_id, mapping_id, natural_key_hash, state, finished_at) VALUES ($1,$2,$3,'refused',now())`, [...of, `${domain}-1`]);
      await sql(`INSERT INTO path_lifecycle (tenant_id, mapping_id, domain, state, first_activated_at) VALUES ($1,$2,$3,'paused',now())`, [...of, domain]);
      await sql(`INSERT INTO scope_selection (tenant_id, mapping_id, domain, included) VALUES ($1,$2,$3,true)`, [...of, domain]);
      await sql(`INSERT INTO sync_checkpoint (tenant_id, mapping_id, domain, collection) VALUES ($1,$2,$3,'A')`, [...of, domain]);
      await sql(`INSERT INTO collection_mapping (tenant_id, mapping_id, domain, source_collection, target_collection) VALUES ($1,$2,$3,'A','A')`, [...of, domain]);
      await setCursor(mapping, ownCursorKey(domain, 'A'));
    }
    await sql(`INSERT INTO verification_run (tenant_id, mapping_id, state, finished_at, report) VALUES ($1,$2,'done',now(),'{}'::jsonb)`, of);
    await sql(`INSERT INTO cutover_state (tenant_id, mapping_id, state, phase, verification_status) VALUES ($1,$2,'READY_FOR_CUTOVER','verification','pass')`, of);
    await sql(`INSERT INTO cutover (tenant_id, mapping_id) VALUES ($1,$2)`, of);
    await sql(`INSERT INTO run (tenant_id, mapping_id, kind, status, started_at) VALUES ($1,$2,'confirm','succeeded',now())`, of);
    await sql(`INSERT INTO app_event (tenant_id, mapping_id, level, event, reference) VALUES ($1,$2,'warn','sync.email.note','0190b00c')`, of);
    await sql(`INSERT INTO backup_target (tenant_id, mapping_id, kind) VALUES ($1,$2,'local')`, of);
    await sql(`INSERT INTO mapping_link (tenant_id, mapping_id, purpose, secret_hash, created_by, expires_at) VALUES ($1,$2,'view','x','somebody',now())`, of);
    await sql(`INSERT INTO correspondent_list (tenant_id, mapping_id, anchor_id, consented_by, notice) VALUES ($1,$2,$2,'somebody','1')`, of);
    await sql(`INSERT INTO correspondent (tenant_id, mapping_id, anchor_id, sender_key, kind, domain) VALUES ($1,$2,$2,'list:one','list','example.org')`, of);
    for (const [hash, subject] of [['a', 'mailbox'], ['b', 'drive_item'], ['c', 'calendar'], ['d', 'something_new']] as const) {
      await sql(`INSERT INTO share_grant (tenant_id, mapping_id, grant_hash, subject, on_label, role, raw, verdict, verdict_target) VALUES ($1,$2,$3,$4,'A','reader','{}','manual','x')`, [...of, hash, subject]);
    }
    await sql(`INSERT INTO decision (tenant_id, mapping_id, category, summary, subject_key) VALUES ($1,$2,'quota','waits',$2::uuid::text)`, of);
    await sql(`INSERT INTO decision (tenant_id, mapping_id, category, summary, subject_key, status, resolved_at) VALUES ($1,$2,'quota','answered','q2','resolved',now())`, of);
    if (managedToo) {
      await sql(`INSERT INTO migration_visit (tenant_id, mapping_id, visited_at) VALUES ($1,$2,now())`, of);
      await sql(`INSERT INTO migration_cadence_said (tenant_id, mapping_id, step, counted_from, said_at) VALUES ($1,$2,'daily',now(),now())`, of);
      const person = await sql(`INSERT INTO person (tenant_id, display_name) VALUES ($1,'Anna') RETURNING id`, [tenant]);
      await sql(`INSERT INTO person_migration (tenant_id, mapping_id, person_id) VALUES ($1,$2,$3)`, [...of, person[0]!.id]);
    }
  }

  beforeAll(async () => {
    await sql(`DELETE FROM tenant WHERE id = ANY($1::uuid[])`, [[ORGANISATION, ANOTHER]]);
    for (const [tenant, n] of [[ORGANISATION, '1'], [ANOTHER, '2']] as const) {
      await sql(`INSERT INTO tenant (id, name) VALUES ($1,'starting over')`, [tenant]);
      await sql(`INSERT INTO connection (id, tenant_id, role, kind, display_name) VALUES ($1,$2,'source','imap','x')`, [`${P}1${n}`, tenant]);
      await sql(`INSERT INTO mailbox (id, tenant_id, connection_id, kind, primary_address) VALUES ($1,$2,$3,'user','anna@example.org')`, [`${P}2${n}`, tenant, `${P}1${n}`]);
    }
  });
  beforeEach(async () => {
    await sql(`DELETE FROM run WHERE tenant_id = ANY($1::uuid[])`, [[ORGANISATION, ANOTHER]]);
    await sql(`DELETE FROM app_event WHERE tenant_id = ANY($1::uuid[])`, [[ORGANISATION, ANOTHER]]);
    // Its list of shares has no key to it, and goes by itself.
    await sql(`DELETE FROM share_grant WHERE tenant_id = ANY($1::uuid[])`, [[ORGANISATION, ANOTHER]]);
    await sql(`DELETE FROM mailbox_mapping WHERE tenant_id = ANY($1::uuid[])`, [[ORGANISATION, ANOTHER]]);
    for (const [mapping, tenant, box, folder] of [[MINE, ORGANISATION, '21', null], [BESIDE, ORGANISATION, '21', 'Beside'], [THEIRS, ANOTHER, '22', null]] as const) {
      await sql(`INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, target_folder_prefix, status) VALUES ($1,$2,$3,$4,'paused')`, [mapping, tenant, P + box, folder]);
    }
  });

  describe('what becomes of each table', () => {
    it('is decided for every one that has a migration in it', async () => {
      const decided = Object.keys(WHAT_BECOMES_OF).filter((table) => managedToo || !['migration_cadence_said', 'migration_visit', 'person_migration'].includes(table));
      expect(await tables()).toEqual(decided.sort());
    });

    it('is done to this migration, and to no other, whether of this organisation or of another', async () => {
      for (const mapping of [MINE, BESIDE, THEIRS]) await everything(mapping);
      // So that what it says of each table says something: there is a row to lose, but for the trail, which has none yet.
      const empty = (await Promise.all((await tables()).map(async (table) => ({ table, n: await count(table, BESIDE) })))).filter(({ n }) => n === 0);
      expect(empty.map(({ table }) => table)).toEqual(['cutover_event']);
      const before = await ofTheOthers();
      await ledger(async (l) => {
        await l.aboutToStartOver(ORGANISATION, MINE, ALL);
        await l.forgetCopy(ORGANISATION, MINE, 'email', 'email-1', { targetId: 'there/email-1', targetVersion: 'v1' }, { key: START_OVER_REMOVED_KEY, value: 'x' });
        await l.draftAgain(ORGANISATION, MINE, ALL);
      });
      expect(await ofTheOthers()).toEqual(before);
      for (const table of await tables()) {
        const goes = WHAT_BECOMES_OF[table]!.startsWith('goes');
        if (table === 'cursor' || table === 'decision') continue;
        expect([table, (await count(table)) === 0]).toEqual([table, goes]);
      }
      expect(await cursorKeys()).toEqual([CHECKS_TAKEN_BACK_KEY, START_OVER_REMOVED_KEY]);
      expect(await sql(`SELECT summary FROM decision WHERE mapping_id = $1`, [MINE])).toEqual([{ summary: 'answered' }]);
      expect(await sql(`SELECT state, phase, verification_status FROM cutover_state WHERE mapping_id = $1`, [MINE])).toEqual([{ state: 'FAILED', phase: 'rollback', verification_status: 'pending' }]);
      expect(await sql(`SELECT DISTINCT state, completed_at, first_completed_at, last_pass_metrics FROM migration_status WHERE mapping_id = $1`, [MINE])).toEqual([
        { state: 'pending', completed_at: null, first_completed_at: null, last_pass_metrics: null },
      ]);
    });

    it('asked by another organisation for this one, nothing at all', async () => {
      await everything(MINE);
      const before = await sql(`SELECT to_jsonb(one)::text AS r FROM item AS one WHERE mapping_id = $1 ORDER BY 1`, [MINE]);
      await as(ANOTHER, async (db) => {
        const theirs = new PgLedger(db);
        // Under row security no row of this one is to be seen, whoever it says it is. What it would write is refused.
        for (const tenant of [ANOTHER, ORGANISATION]) {
          expect(await theirs.rowsAfter(tenant, MINE, 'email', undefined, 10)).toEqual([]);
          expect(await theirs.forgetCopy(tenant, MINE, 'email', 'email-1', { targetId: 'there/email-1', targetVersion: 'v1' }, { key: 'x', value: 'x' })).toBe(false);
        }
      });
      await expect(as(ANOTHER, (db) => new PgLedger(db).draftAgain(ORGANISATION, MINE, ALL))).rejects.toThrow();
      await expect(as(ANOTHER, (db) => new PgLedger(db).aboutToStartOver(ORGANISATION, MINE, ALL))).rejects.toThrow();
      expect(await sql(`SELECT to_jsonb(one)::text AS r FROM item AS one WHERE mapping_id = $1 ORDER BY 1`, [MINE])).toEqual(before);
      expect(await count('verification_run')).toBe(1);
    });
  });

  describe('the rows of a kind, a page at a time', () => {
    it('are all of it, whatever became of each, in the order of their keys', async () => {
      for (const [key, status] of [['c', 'adopted'], ['a', 'copied'], ['d', 'failed'], ['b', 'tombstoned']] as const) await put(MINE, 'email', key, { status });
      await put(MINE, 'file', 'bb');
      await put(BESIDE, 'email', 'bbb');
      const page = (after: string | undefined, most: number) => ledger(async (l) => (await l.rowsAfter(ORGANISATION, MINE, 'email', after, most)).map((r) => [r.naturalKeyHash, r.status]));
      expect(await page(undefined, 3)).toEqual([['a', 'copied'], ['b', 'tombstoned'], ['c', 'adopted']]);
      expect(await page('c', 3)).toEqual([['d', 'failed']]);
      expect(await page('d', 3)).toEqual([]);
    });

    it('in one order, whatever type of item the books call each', async () => {
      const types = { a: 'mail', b: 'task', c: 'mail', d: 'calendar', e: 'contact', f: 'file', g: 'calendar' };
      for (const [key, type] of Object.entries(types).reverse()) {
        await put(MINE, 'email', key);
        await sql(`UPDATE item SET item_type = $3 WHERE mapping_id = $1 AND natural_key_hash = $2`, [MINE, key, type]);
      }
      const page = (after: string | undefined, most: number) => ledger(async (l) => (await l.rowsAfter(ORGANISATION, MINE, 'email', after, most)).map((r) => r.naturalKeyHash).join(''));
      expect([await page(undefined, 3), await page('c', 2), await page('e', 10)]).toEqual(['abc', 'de', 'fg']);
    });
  });

  describe('before the first copy goes', () => {
    it('everything of these kinds is listed from its beginning, and what left the old account since is heard once more', async () => {
      const [mail, file] = [ownCursorKey('email', 'A'), ownCursorKey('file', 'A')];
      for (const key of [mail, file, keywordCursorKey(mail), discardedScanCursorKey('Trash'), windowCursorKey(mail), windowRecordKey('email'), windowRecordKey('file'), sharedPlaceKey('contact', 'A')]) await setCursor(MINE, key);
      const stays = [MESSAGE_IDS_OF_SEVERAL_KEY, FILES_WERE_SWITCHED_BACK_KEY, START_OVER_ORDERED_KEY, STARTED_OVER_KEY, OLD_COPIES_ORDERED_KEY];
      for (const key of stays) await setCursor(MINE, key);
      await ledger((l) => l.aboutToStartOver(ORGANISATION, MINE, ['email']));
      const after = [...stays, CHECKS_TAKEN_BACK_KEY, beforeItStartedOverKey(mail), beforeItStartedOverKey(windowCursorKey(mail)), file, windowRecordKey('file'), sharedPlaceKey('contact', 'A')].sort();
      expect(await cursorKeys()).toEqual(after);
      // And once more changes nothing: what stands beside a cursor is the first one that there was.
      await setCursor(MINE, mail, 'later');
      await ledger((l) => l.aboutToStartOver(ORGANISATION, MINE, ['email']));
      expect(await cursorKeys()).toEqual(after);
      expect(await sql(`SELECT cursor_value AS v FROM cursor WHERE mapping_id = $1 AND folder_path = $2`, [MINE, beforeItStartedOverKey(mail)])).toEqual([{ v: '7' }]);
    });

    it('no kind of these is called finished, and the others are as they were', async () => {
      await everything(MINE);
      await sql(`INSERT INTO migration_status (tenant_id, mapping_id, domain, state, started_at, completed_at) VALUES ($1,$2,'contact','stopped',now(),now()), ($1,$2,'calendar','skipped',now(),now())`, [ORGANISATION, MINE]);
      await sql(`UPDATE migration_status SET state = 'failed', last_error = 'x', last_error_category = 'auth_expired', failed_side = 'target', last_error_reference = '0190b00c' WHERE mapping_id = $1 AND domain = 'email'`, [MINE]);
      const states = async () =>
        (await sql(`SELECT domain, state, completed_at IS NULL AND first_completed_at IS NULL AS never, last_error AS e, last_error_category AS c FROM migration_status WHERE mapping_id = $1 ORDER BY 1`, [MINE])).map(
          ({ domain, state, never, e, c }) => [domain, state, never, e, c],
        );
      await ledger((l) => l.aboutToStartOver(ORGANISATION, MINE, ['email', 'contact', 'calendar']));
      expect(await states()).toEqual([
        ['calendar', 'skipped', true, null, null],
        ['contact', 'stopped', true, null, null],
        ['email', 'pending', true, null, null],
        ['file', 'completed', false, null, null],
      ]);
      // Asked again it writes nothing that is so already.
      const when = () => sql(`SELECT updated_at FROM migration_status WHERE mapping_id = $1 ORDER BY domain`, [MINE]);
      const first = await when();
      await ledger((l) => l.aboutToStartOver(ORGANISATION, MINE, ['email', 'contact', 'calendar']));
      expect(await when()).toEqual(first);
    });

    it('no check that passed says anything any more, and one that is running lands nowhere', async () => {
      await everything(MINE);
      const [running] = await sql(`INSERT INTO verification_run (tenant_id, mapping_id, state) VALUES ($1,$2,'running') RETURNING id`, [ORGANISATION, MINE]);
      await ledger((l) => l.aboutToStartOver(ORGANISATION, MINE, ['email']));
      // As the hosted edition's check ends (`landRun`).
      await sql(`UPDATE verification_run SET state = 'done', finished_at = now(), report = '{}'::jsonb WHERE id = $1`, [running!.id]);
      expect(await count('verification_run')).toBe(0);
      expect(await sql(`SELECT domain FROM verification WHERE mapping_id = $1`, [MINE])).toEqual([{ domain: 'file' }]);
      expect(await sql(`SELECT domain, confirmed_answer AS a, confirmed_at IS NULL AS n FROM item WHERE mapping_id = $1 ORDER BY 1`, [MINE])).toEqual([
        { domain: 'email', a: null, n: true },
        { domain: 'file', a: 'match', n: false },
      ]);
    });

    it.each(['PREPARING', 'READY_FOR_CUTOVER', 'APPROVED'] as const)('a switch that is %s fails, and the preparation under way cannot say that it is ready', async (state) => {
      const make = (domain: string | null) => sql(`INSERT INTO cutover_state (tenant_id, mapping_id, domain, state, phase, verification_status) VALUES ($1,$2,$3,$4,'verification','pass')`, [ORGANISATION, MINE, domain, state]);
      await make(null);
      await make('email');
      await make('file');
      await ledger((l) => l.aboutToStartOver(ORGANISATION, MINE, ['email']));
      await ledger((l) => l.aboutToStartOver(ORGANISATION, MINE, ['email']));
      expect(await sql(`SELECT domain, state, verification_status AS v FROM cutover_state WHERE mapping_id = $1 ORDER BY domain NULLS FIRST`, [MINE])).toEqual([
        { domain: null, state: 'FAILED', v: 'pending' },
        { domain: 'email', state: 'FAILED', v: 'pending' },
        { domain: 'file', state, v: 'pass' },
      ]);
      // Said once for each, and read back as the store reads it.
      const told = await as(ORGANISATION, (db) => new CutoverStore(db).loadEvents(ORGANISATION, MINE));
      expect(told.map(({ fromState, toState }) => [fromState, toState])).toEqual([[state, 'FAILED']]);
      expect(told[0]!.reason).toContain('starting over');
      await expect(as(ORGANISATION, (db) => new CutoverStore(db).transitionState(ORGANISATION, MINE, 'READY_FOR_CUTOVER', { attempt: 1 }))).rejects.toThrow('Invalid transition from FAILED');
      // And its owner can prepare it again.
      expect((await as(ORGANISATION, (db) => new CutoverStore(db).transitionState(ORGANISATION, MINE, 'PREPARING', { attempt: 2 }, 'email'))).state).toBe('PREPARING');
    });

    it.each(['CUTOVER_IN_PROGRESS', 'GRACE_PERIOD', 'COMPLETED', 'ROLLED_BACK', 'FAILED'] as const)('one that is %s is left alone', async (state) => {
      await sql(`INSERT INTO cutover_state (tenant_id, mapping_id, state, phase, verification_status) VALUES ($1,$2,$3,'cutover','pass')`, [ORGANISATION, MINE, state]);
      await ledger((l) => l.aboutToStartOver(ORGANISATION, MINE, ALL));
      expect(await sql(`SELECT state, verification_status AS v FROM cutover_state WHERE mapping_id = $1`, [MINE])).toEqual([{ state, v: 'pass' }]);
      expect(await count('cutover_event')).toBe(0);
    });

    it('and that it started over outlives the old account being put right, which drops all else that was kept with the cursors', async () => {
      for (const key of ['INBOX', STARTED_OVER_KEY, START_OVER_ORDERED_KEY]) await setCursor(MINE, key);
      await setCursor(BESIDE, 'INBOX');
      await as(ORGANISATION, (db) => new PgCursorStore(db).clear(ORGANISATION, MINE));
      expect([await cursorKeys(), await cursorKeys(BESIDE)]).toEqual([[STARTED_OVER_KEY], ['INBOX']]);
    });

    it('with how much of it may be copied again without being counted, also where no pass took that over from the removal yet', async () => {
      const removal = { of: REMOVED_AT, kinds: { file: { goes: 2, alreadyGone: 0, stays: {}, bytes: 5000, done: true } }, endedAt: REMOVED_AT };
      await setCursor(MINE, STARTED_OVER_KEY, '{"again":{"email":70}}');
      await setCursor(MINE, START_OVER_REMOVED_KEY, JSON.stringify(removal));
      const mayComeAgain = () => as(ORGANISATION, (db) => bytesToCopyAgain(startOverOf(db, ORGANISATION, MINE)));
      // And asked once more it is not doubled.
      for (let n = 0; n < 2; n += 1) {
        await as(ORGANISATION, (db) => new PgCursorStore(db).clear(ORGANISATION, MINE));
        expect([await mayComeAgain(), await cursorKeys()]).toEqual([{ email: 70, file: 5000 }, [STARTED_OVER_KEY]]);
      }
    });

    it('and what its last order knew by name goes once it runs again, and not before', async () => {
      const named = async () => (await cursorKeys()).includes(START_OVER_NAMES_KEY) && (await sql(`SELECT cursor_value <> '' AS v FROM cursor WHERE mapping_id = $1 AND folder_path = $2`, [MINE, START_OVER_NAMES_KEY]))[0]!.v;
      for (const mapping of [MINE, BESIDE]) await setCursor(mapping, START_OVER_NAMES_KEY, '{"x":{"stays":{"email":{"only_copy":["Invoice"]}}}}');
      const goes = (to: string) => as(ORGANISATION, (db) => askBeforeItRuns(db, ORGANISATION, MINE, { from: 'paused', to }));
      for (const to of ['paused', 'done']) await goes(to);
      expect(await named()).toBe(true);
      await goes('active');
      expect(await named()).toBe(false);
      expect(await sql(`SELECT cursor_value <> '' AS v FROM cursor WHERE mapping_id = $1`, [BESIDE])).toEqual([{ v: true }]);
    });

    it('of no kind at all, nothing', async () => {
      await everything(MINE);
      await ledger(async (l) => {
        await l.aboutToStartOver(ORGANISATION, MINE, []);
        await l.draftAgain(ORGANISATION, MINE, []);
      });
      expect([await count('verification_run'), await count('item'), await cursorKeys()]).toEqual([1, 2, [ownCursorKey('email', 'A'), ownCursorKey('file', 'A')].sort()]);
    });
  });

  describe('whether no data type has switched over', () => {
    const before = (tenant = ORGANISATION) => as(tenant, (db) => isBeforeEverySwitch(db, tenant, MINE));
    beforeEach(async () => {
      for (const domain of ['email', 'file']) {
        await sql(`INSERT INTO scope_selection (tenant_id, mapping_id, domain, included) VALUES ($1,$2,$3,true)`, [ORGANISATION, MINE, domain]);
        await sql(`INSERT INTO path_lifecycle (tenant_id, mapping_id, domain, state, first_activated_at) VALUES ($1,$2,$3,'active',now())`, [ORGANISATION, MINE, domain]);
      }
    });
    const files = (state: string) => sql(`UPDATE path_lifecycle SET state = $2 WHERE mapping_id = $1 AND domain = 'file'`, [MINE, state]);

    it.each(['cutover', 'continuous', 'done'])('is no once one of them is %s, whatever the migration’s own status says', async (state) => {
      expect(await before()).toBe(true);
      await files(state);
      // `active` is what the two rows add up to, for its mail runs on. `paused` is what an operator writes by hand in an incident, and no row with it.
      for (const status of ['active', 'paused'] as const) {
        await sql(`UPDATE mailbox_mapping SET status = $2 WHERE id = $1`, [MINE, status]);
        expect([status, await before()]).toEqual([status, false]);
      }
    });

    it('also where that one is switched off by now, and so is no data type of the migration any more', async () => {
      await files('cutover');
      await sql(`UPDATE scope_selection SET included = false WHERE mapping_id = $1 AND domain = 'file'`, [MINE]);
      expect(await before()).toBe(false);
    });

    it('goes by the status too, for a data type that has no row of its own', async () => {
      await sql('DELETE FROM path_lifecycle WHERE mapping_id = $1', [MINE]);
      expect(await before()).toBe(true);
      await sql(`UPDATE mailbox_mapping SET status = 'cutover' WHERE id = $1`, [MINE]);
      expect(await before()).toBe(false);
    });

    it('and is no for a migration that is not there, or is another organisation’s', async () => {
      expect(await before(ANOTHER)).toBe(false);
      await sql('DELETE FROM mailbox_mapping WHERE id = $1', [MINE]);
      expect(await before()).toBe(false);
    });
  });

  describe('a copy that went is forgotten', () => {
    const note = { key: START_OVER_REMOVED_KEY, value: '{"goes":1}' };
    const forget = (key: string, was: { targetId: string; targetVersion?: string }, domain: DiscoveryDomain = 'email') =>
      ledger((l) => l.forgetCopy(ORGANISATION, MINE, domain, key, was, note));

    it.each(['copied', 'updated'])('its row (%s), what was written of its removals, and the count, together', async (status) => {
      await put(MINE, 'email', 'a', { status });
      await put(MINE, 'email', 'b');
      await put(BESIDE, 'email', 'a');
      for (const [mapping, key] of [[MINE, 'a'], [MINE, 'b'], [BESIDE, 'a']] as const) {
        await sql(`INSERT INTO apply_receipt (tenant_id, mapping_id, natural_key_hash, state) VALUES ($1,$2,$3,'queued')`, [ORGANISATION, mapping, key]);
      }
      expect(await forget('a', { targetId: 'there/a', targetVersion: 'v1' })).toBe(true);
      expect([await keys(), await keys(BESIDE)]).toEqual([['email b'], ['email a']]);
      expect(await sql(`SELECT mapping_id AS m, natural_key_hash AS k FROM apply_receipt WHERE tenant_id = $1 ORDER BY 2`, [ORGANISATION])).toEqual([{ m: BESIDE, k: 'a' }, { m: MINE, k: 'b' }]);
      expect(await sql(`SELECT cursor_value AS v FROM cursor WHERE mapping_id = $1 AND folder_path = $2`, [MINE, note.key])).toEqual([{ v: note.value }]);
      // The next one writes over the count of this one.
      expect(await ledger((l) => l.forgetCopy(ORGANISATION, MINE, 'email', 'b', { targetId: 'there/b', targetVersion: 'v1' }, { ...note, value: '{"goes":2}' }))).toBe(true);
      expect(await sql(`SELECT cursor_value AS v FROM cursor WHERE mapping_id = $1 AND folder_path = $2`, [MINE, note.key])).toEqual([{ v: '{"goes":2}' }]);
    });

    it.each([
      ['has another copy by now', {}, { targetId: 'there/other', targetVersion: 'v1' }],
      ['has the copy in another version', {}, { targetId: 'there/a', targetVersion: 'v2' }],
      ['has a version, and the one that was removed had none', {}, { targetId: 'there/a' }],
      ['has no version, and the one that was removed had one', { target_version: null }, { targetId: 'there/a', targetVersion: 'v1' }],
      ['is of somebody\'s own', { status: 'adopted' }, { targetId: 'there/a', targetVersion: 'v1' }],
      ['was removed on its owner\'s word', { status: 'tombstoned' }, { targetId: 'there/a', targetVersion: 'v1' }],
      ['failed', { status: 'failed' }, { targetId: 'there/a', targetVersion: 'v1' }],
      ['is left behind', { status: 'left_behind' }, { targetId: 'there/a', targetVersion: 'v1' }],
      ['is not there', { natural_key_hash: 'z' }, { targetId: 'there/a', targetVersion: 'v1' }],
    ])('not where the row %s: then nothing is written', async (_what, more, was) => {
      await put(MINE, 'email', 'a', more);
      await sql(`INSERT INTO apply_receipt (tenant_id, mapping_id, natural_key_hash, state) VALUES ($1,$2,'a','queued')`, [ORGANISATION, MINE]);
      expect(await forget('a', was)).toBe(false);
      expect([(await keys()).length, await count('apply_receipt'), await cursorKeys()]).toEqual([1, 1, []]);
    });

    it('of a copy that never had a version, when that is what was removed', async () => {
      await put(MINE, 'email', 'a', { target_version: null });
      expect(await forget('a', { targetId: 'there/a' })).toBe(true);
      expect(await keys()).toEqual([]);
    });

    it('not its row alone: where the count cannot be written, the row is still there', async () => {
      await put(MINE, 'email', 'a');
      await sql(`INSERT INTO apply_receipt (tenant_id, mapping_id, natural_key_hash, state) VALUES ($1,$2,'a','queued')`, [ORGANISATION, MINE]);
      // The database takes no text with a NUL in it.
      await expect(ledger((l) => l.forgetCopy(ORGANISATION, MINE, 'email', 'a', { targetId: 'there/a', targetVersion: 'v1' }, { key: note.key, value: 'a\u0000b' }))).rejects.toThrow();
      expect([await keys(), await count('apply_receipt'), await cursorKeys()]).toEqual([['email a'], 1, []]);
      await sql(`ALTER TABLE cursor ADD CONSTRAINT takes_no_note CHECK (folder_path <> '${note.key}' OR mapping_id <> '${MINE}')`);
      try {
        await expect(forget('a', { targetId: 'there/a', targetVersion: 'v1' })).rejects.toThrow();
      } finally {
        await sql(`ALTER TABLE cursor DROP CONSTRAINT takes_no_note`);
      }
      expect([await keys(), await count('apply_receipt'), await cursorKeys()]).toEqual([['email a'], 1, []]);
    });

    it('a receipt under a key that another kind has as well stays', async () => {
      await put(MINE, 'email', 'a');
      await put(MINE, 'file', 'a');
      await sql(`INSERT INTO apply_receipt (tenant_id, mapping_id, natural_key_hash, state) VALUES ($1,$2,'a','queued')`, [ORGANISATION, MINE]);
      expect(await forget('a', { targetId: 'there/a', targetVersion: 'v1' })).toBe(true);
      expect([await keys(), await count('apply_receipt')]).toEqual([['file a'], 1]);
    });
  });

  describe('an order that is stopped while one copy was being removed', () => {
    /** As a worker leaves it that is killed right after a removal: the copy can be gone, and its row says that it is there. */
    const halfway = (key: string) => setCursor(MINE, START_OVER_REMOVED_KEY, JSON.stringify({ of: 'x', kinds: { email: { goes: 3, alreadyGone: 0, stays: {}, bytes: 20 } }, sending: { domain: 'email', key } }));
    const kept = async () => JSON.parse((await sql(`SELECT cursor_value AS v FROM cursor WHERE mapping_id = $1 AND folder_path = $2`, [MINE, START_OVER_REMOVED_KEY]))[0]!.v as string) as object;
    beforeEach(async () => {
      for (const key of ['a', 'b']) await put(MINE, 'email', key);
      await put(BESIDE, 'email', 'a');
      await setCursor(MINE, START_OVER_ORDERED_KEY, JSON.stringify({ at: '2027-01-02T10:00:00.000Z', kinds: ['email'], confirmed: { at: 'x', countedAt: 'y', goes: 5 } }));
    });
    const stop = () => as(ORGANISATION, (db) => stopStartOver(startOverOf(db, ORGANISATION, MINE), new Date()));

    it('takes the row of that copy with it at the door, and no other', async () => {
      await halfway('a');
      expect(await stop()).toMatchObject({ state: 'ended', because: 'stopped_by_hand' });
      expect([await keys(), await keys(BESIDE)]).toEqual([['email b'], ['email a']]);
      // Its ten bytes count as those that went, for they come once more.
      expect(await kept()).toEqual({ of: 'x', kinds: { email: { goes: 3, alreadyGone: 0, stays: {}, bytes: 30 } } });
    });
    it('and where a run wrote it down in the meantime, nothing', async () => {
      await halfway('went');
      await stop();
      expect([await keys(), await kept()]).toEqual([['email a', 'email b'], { of: 'x', kinds: { email: { goes: 3, alreadyGone: 0, stays: {}, bytes: 20 } } }]);
    });
  });

  describe('of a file that moved', () => {
    const old = { source_ref_href: 'number-1', status: 'tombstoned', moved_to_collection: 'B', moved_to_natural_key_hash: 'new', deletion_applied_at: REMOVED_AT };
    /** Removed with *Delete it here too*, though the file had only moved. */
    const thrownAway = { ...old, deletion_reported_at: REMOVED_AT };
    const removed = () => ledger((l) => l.removedKeys(ORGANISATION, MINE, 'file'));
    const forgetTheNewOne = () => ledger((l) => l.forgetCopy(ORGANISATION, MINE, 'file', 'new', { targetId: 'there/new', targetVersion: 'v1' }, { key: 'x', value: 'x' }));

    it('the row of its first copy goes with the one it has now, or it would read as a file that had to go', async () => {
      await put(MINE, 'file', 'old', thrownAway);
      await put(MINE, 'file', 'new', { source_ref_href: 'number-1' });
      // Of another file, that did have to go.
      await put(MINE, 'file', 'gone', { source_ref_href: 'number-2', status: 'tombstoned', deletion_reported_at: REMOVED_AT, deletion_applied_at: REMOVED_AT });
      expect(await removed()).toEqual(['gone']);
      expect(await forgetTheNewOne()).toBe(true);
      expect(await removed()).toEqual(['gone']);
      expect(await keys()).toEqual(['file gone']);
    });

    it('and so does one that its owner threw away by hand, and that had a copy under another name', async () => {
      await put(MINE, 'file', 'aside', { source_ref_href: 'number-1', status: 'tombstoned', superseded_by_natural_key_hash: 'x' });
      await put(MINE, 'file', 'new', { source_ref_href: 'number-1' });
      expect(await removed()).toEqual([]);
      expect(await forgetTheNewOne()).toBe(true);
      expect([await removed(), await keys()]).toEqual([[], []]);
    });

    it('not what its owner had removed, where the file has come back beside it', async () => {
      await put(MINE, 'file', 'old', { source_ref_href: 'number-1', status: 'tombstoned', deletion_reported_at: REMOVED_AT, deletion_applied_at: REMOVED_AT });
      await put(MINE, 'file', 'new', { source_ref_href: 'number-1' });
      expect(await forgetTheNewOne()).toBe(true);
      expect(await keys()).toEqual(['file old']);
    });

    it('and the old copy that *Remove the old copy* took away stays until the end, and then goes', async () => {
      await put(MINE, 'file', 'old', { ...old, move_acknowledged_at: REMOVED_AT });
      await put(MINE, 'file', 'new', { source_ref_href: 'number-1' });
      expect(await forgetTheNewOne()).toBe(true);
      expect(await keys()).toEqual(['file old']);
      await ledger((l) => l.draftAgain(ORGANISATION, MINE, ['file']));
      expect(await keys()).toEqual([]);
    });
  });

  describe('of an email that lay in two folders, and its copy of the first was removed with *Delete it here too*', () => {
    beforeEach(async () => {
      await put(MINE, 'email', 'letter', { status: 'tombstoned', deletion_reported_at: REMOVED_AT, deletion_applied_at: REMOVED_AT });
      await put(MINE, 'email', 'letter-in-B', { collection: 'B', place_of: 'letter' });
      await put(MINE, 'email', 'another', { status: 'tombstoned', deletion_reported_at: REMOVED_AT, deletion_applied_at: REMOVED_AT });
      await put(BESIDE, 'email', 'letter', { status: 'tombstoned', deletion_reported_at: REMOVED_AT, deletion_applied_at: REMOVED_AT });
    });
    const forgetTheSecond = () => ledger((l) => l.forgetCopy(ORGANISATION, MINE, 'email', 'letter-in-B', { targetId: 'there/letter-in-B', targetVersion: 'v1' }, { key: 'x', value: 'x' }));

    it('the first row goes with the second one, or the email would be kept away from every folder', async () => {
      await forgetTheSecond();
      expect(await keys()).toEqual(['email another']);
      expect(await keys(BESIDE)).toEqual(['email letter']);
    });
    it('and where the second one stays until the end, both go then', async () => {
      await ledger((l) => l.draftAgain(ORGANISATION, MINE, ['email']));
      expect(await keys()).toEqual(['email another']);
    });
    it('and not where the second one was removed as well', async () => {
      await sql(`UPDATE item SET status = 'tombstoned', deletion_applied_at = now() WHERE mapping_id = $1 AND natural_key_hash = 'letter-in-B'`, [MINE]);
      await ledger((l) => l.draftAgain(ORGANISATION, MINE, ['email']));
      expect(await keys()).toEqual(['email another', 'email letter', 'email letter-in-B']);
    });
  });

  describe('a draft again', () => {
    it('of each kind of row, as the plan says', async () => {
      const theirOwnWord = { status: 'tombstoned', target_ref: '{}' };
      await put(MINE, 'file', 'deleted here too', { ...theirOwnWord, deletion_trashed_at: REMOVED_AT, deletion_applied_at: REMOVED_AT });
      await put(MINE, 'file', 'thrown away there', { ...theirOwnWord, source_ref_href: 'number-1', superseded_by_natural_key_hash: 'x' });
      await put(MINE, 'email', 'a mail deleted here too', { ...theirOwnWord, deletion_trashed_at: REMOVED_AT, deletion_applied_at: REMOVED_AT });
      // An old copy whose file moved, and was deleted after that: it is the move that was answered.
      await put(MINE, 'file', 'its old copy', { ...theirOwnWord, moved_to_natural_key_hash: 'copied', deletion_applied_at: REMOVED_AT, move_acknowledged_at: REMOVED_AT });
      for (const status of ['pending', 'copied', 'updated', 'adopted', 'skipped', 'failed', 'left_behind', 'deleted_source', 'superseded']) {
        await put(MINE, 'file', status, { status, ...(status === 'left_behind' ? { target_ref: '{}' } : {}) });
      }
      await put(MINE, 'file', 'kept', { deletion_reported_at: REMOVED_AT, deletion_acknowledged_at: REMOVED_AT });
      for (const key of ['deleted here too', 'copied']) await sql(`INSERT INTO apply_receipt (tenant_id, mapping_id, natural_key_hash, state, finished_at) VALUES ($1,$2,$3,'applied',now())`, [ORGANISATION, MINE, key]);
      await ledger((l) => l.draftAgain(ORGANISATION, MINE, ALL));
      expect(await keys()).toEqual(['email a mail deleted here too', 'file deleted here too', 'file thrown away there']);
      expect(await sql(`SELECT natural_key_hash AS k FROM apply_receipt WHERE mapping_id = $1`, [MINE])).toEqual([{ k: 'deleted here too' }]);
      // And a pass knows them for what they are, as it did.
      expect((await ledger((l) => l.removedKeys(ORGANISATION, MINE, 'file'))).slice().sort()).toEqual(['deleted here too', 'thrown away there']);
    });

    it('of one kind alone, everything of the others stays', async () => {
      await everything(MINE);
      for (const key of [windowRecordKey('email'), windowRecordKey('file'), OLD_COPIES_ORDERED_KEY, beforeItStartedOverKey(ownCursorKey('file', 'B')), 'mail or a calendar', keywordCursorKey('A')]) await setCursor(MINE, key);
      const mine = async (table: string, what: string) => (await sql(`SELECT ${what} AS w FROM ${table} WHERE mapping_id = $1 ORDER BY 1`, [MINE])).map(({ w }) => w);
      await ledger((l) => l.draftAgain(ORGANISATION, MINE, ['file']));
      expect(await keys()).toEqual(['email email-1']);
      expect(await mine('item', 'confirmed_answer')).toEqual(['match']);
      for (const table of ['migration_discovery', 'place_made', 'verification', 'sync_checkpoint']) expect([table, await mine(table, 'domain')]).toEqual([table, ['email']]);
      expect(await mine('migration_status', `domain || ' ' || state`)).toEqual(['email completed', 'file pending']);
      expect(await mine('apply_receipt', 'natural_key_hash')).toEqual(['email-1']);
      // What does not say of which kind it is stays too.
      expect(await mine('share_grant', 'subject')).toEqual(['calendar', 'mailbox', 'something_new']);
      expect(await mine('decision', 'status')).toEqual(['pending', 'resolved']);
      expect(await cursorKeys()).toEqual([CHECKS_TAKEN_BACK_KEY, windowRecordKey('email'), 'mail or a calendar', keywordCursorKey('A'), 'A'].sort());
    });

    it('of mail alone, and a kind that is chosen and has nothing yet is one of its others', async () => {
      await put(MINE, 'email', 'a');
      await sql(`INSERT INTO decision (tenant_id, mapping_id, category, summary) VALUES ($1,$2,'other','waits')`, [ORGANISATION, MINE]);
      await sql(`INSERT INTO scope_selection (tenant_id, mapping_id, domain, included) VALUES ($1,$2,'contact',true), ($1,$2,'file',false)`, [ORGANISATION, MINE]);
      await ledger((l) => l.draftAgain(ORGANISATION, MINE, ['email']));
      expect([await keys(), await count('decision')]).toEqual([[], 1]);
      await sql(`UPDATE scope_selection SET included = false WHERE mapping_id = $1`, [MINE]);
      await ledger((l) => l.draftAgain(ORGANISATION, MINE, ['email']));
      expect(await count('decision')).toBe(0);
    });

    it('a receipt under a key that another kind has as well stays', async () => {
      await put(MINE, 'email', 'a');
      await put(MINE, 'file', 'a');
      await sql(`INSERT INTO apply_receipt (tenant_id, mapping_id, natural_key_hash, state) VALUES ($1,$2,'a','queued')`, [ORGANISATION, MINE]);
      await ledger((l) => l.draftAgain(ORGANISATION, MINE, ['file']));
      expect([await keys(), await count('apply_receipt')]).toEqual([['email a'], 1]);
      // And so does one under the key of a row that stays, whatever else goes by that key.
      await put(MINE, 'file', 'a', { status: 'tombstoned', deletion_trashed_at: REMOVED_AT, deletion_applied_at: REMOVED_AT });
      await ledger((l) => l.draftAgain(ORGANISATION, MINE, ALL));
      expect([await keys(), await count('apply_receipt')]).toEqual([['file a'], 1]);
    });

    it('is asked twice, and the second time there is nothing left to do', async () => {
      await everything(MINE);
      const all = async () => Object.fromEntries(await Promise.all((await tables()).filter((t) => t !== 'cursor').map(async (t) => [t, await count(t)])));
      await ledger((l) => l.draftAgain(ORGANISATION, MINE, ALL));
      const first = await all();
      await ledger((l) => l.draftAgain(ORGANISATION, MINE, ALL));
      expect(await all()).toEqual(first);
    });
  });

  describe('the places that a migration made', () => {
    const made = (targetId: string, depth: number, name = targetId) => ({ targetId, name, depth });
    it('are told the deepest first, each once, and of this migration and kind alone', async () => {
      await ledger(async (l) => {
        for (const one of [made('A', 0), made('A/B', 1), made('Z', 0), made('A/B/C', 2), made('A/A', 1)]) await l.notePlaceMade(ORGANISATION, MINE, 'file', one);
        await l.notePlaceMade(ORGANISATION, MINE, 'email', made('A', 0, 'Another A'));
        await l.notePlaceMade(ORGANISATION, BESIDE, 'file', made('B', 4));
        await l.notePlaceMade(ORGANISATION, MINE, 'file', made('Z', 0, 'Called so now'));
        // One that was made again under its path, at a server that says which one it is, and then at one that does not.
        for (const madeAs of ['7', '8']) await l.notePlaceMade(ORGANISATION, MINE, 'task', { ...made('A', 0), madeAs });
        for (const more of [{ madeAs: '7' }, {}]) await l.notePlaceMade(ORGANISATION, MINE, 'task', { ...made('B', 0), ...more });
      });
      const told = (domain: DiscoveryDomain) => ledger((l) => l.placesMade(ORGANISATION, MINE, domain));
      expect(await told('file')).toEqual([made('A/B/C', 2), made('A/A', 1), made('A/B', 1), made('A', 0), made('Z', 0, 'Called so now')]);
      await ledger((l) => l.forgetPlaceMade(ORGANISATION, MINE, 'file', 'A'));
      expect((await told('file')).map(({ targetId }) => targetId)).toEqual(['A/B/C', 'A/A', 'A/B', 'Z']);
      expect(await told('email')).toEqual([made('A', 0, 'Another A')]);
      expect(await told('task')).toEqual([{ ...made('A', 0), madeAs: '8' }, made('B', 0)]);
      expect(await ledger((l) => l.placesMade(ORGANISATION, BESIDE, 'file'))).toEqual([made('B', 4)]);
    });

    it('are of one organisation, and no other reads, writes or removes one', async () => {
      await ledger((l) => l.notePlaceMade(ORGANISATION, MINE, 'file', made('A', 0)));
      await as(ANOTHER, async (db) => {
        const theirs = new PgLedger(db);
        expect(await theirs.placesMade(ORGANISATION, MINE, 'file')).toEqual([]);
        await theirs.forgetPlaceMade(ORGANISATION, MINE, 'file', 'A');
      });
      // A row in the other's name is refused by the policy, and the key is taken for a row in its own.
      await expect(as(ANOTHER, (db) => new PgLedger(db).notePlaceMade(ORGANISATION, MINE, 'file', made('B', 0)))).rejects.toThrow();
      await expect(as(ANOTHER, (db) => new PgLedger(db).notePlaceMade(ANOTHER, MINE, 'file', made('A', 0, 'Mine now')))).rejects.toThrow();
      expect(await sql(`SELECT tenant_id AS t, target_id AS i, name AS n FROM place_made WHERE mapping_id = $1`, [MINE])).toEqual([{ t: ORGANISATION, i: 'A', n: 'A' }]);
    });

    it('go with their migration', async () => {
      await ledger((l) => l.notePlaceMade(ORGANISATION, MINE, 'file', made('A', 0)));
      await sql(`DELETE FROM mailbox_mapping WHERE id = $1`, [MINE]);
      expect(await count('place_made')).toBe(0);
    });
  });
}
