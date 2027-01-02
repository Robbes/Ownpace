// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * THE DOORS THAT START WORK, AND A CHECKER FOR WHAT THEY ANSWER.
 *
 * Shared by two guards that press the same doors for two different reasons:
 * `a-hold-that-holds-every-door.unit.test.ts` (an operator hold, workplan 0132
 * T6 (b), and a hold on one organisation, 0143 T2d) and
 * `an-organisation-closed-at-every-door.unit.test.ts` (a closed
 * organisation, workplan 0085 T2). A plain module and not a test, because
 * importing from a `.unit.test.ts` runs every case in it inside the importer.
 * It lives under `__tests__`, which the enqueue sweep skips: it is not the
 * product.
 *
 * What is here:
 *
 *  - `enqueueDoors`, the twelve doors that enqueue a task on a person's press,
 *    each with the rows it would write before it enqueues;
 *  - the sweep's reading of the source: every shipped file, and its code
 *    without comments;
 *  - a small JSON Schema checker for the refusals the spec documents, which
 *    applies only the words those refusals use and fails loudly on any other.
 *
 * The mocks stay in each guard: `vi.mock` is hoisted per file.
 */

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { OLD_COPIES_ORDERED_KEY, START_OVER_ORDERED_KEY } from '@openmig/shared';
import { parse } from 'yaml';

/** One door, as a guard presses it. */
export interface Door {
  /** What the person pressed. */
  readonly name: string;
  /** POST unless said. */
  readonly method?: 'post' | 'put' | 'get';
  readonly path: string;
  /** Its entry in `apps/api/docs/openapi.yaml`. */
  readonly spec: string;
  readonly body?: Record<string, unknown>;
  /** The status the same press answers when nothing refuses it. */
  readonly accepted: number;
  /** The task it enqueues, for a door that enqueues. */
  readonly task?: string;
  /** For a door that writes: the rows it would have written. */
  readonly wrote?: () => Promise<number>;
  /** Put the rows back as they were before a press that went through. */
  readonly reset?: () => Promise<void>;
}

/** The rows a guard's fixture gives the eight doors. */
export interface EnqueueFixture {
  /** A running migration, which may apply deletions. */
  readonly active: string;
  /** A draft (`paused`), which Start activates. */
  readonly draft: string;
  /** A natural-key hash the two apply doors name. */
  readonly hash: string;
  readonly tenant: string;
  /** `SELECT count(*) AS n …`, on the guard's own database. */
  readonly count: (sqlText: string, params: unknown[]) => Promise<number>;
  /** A statement on the guard's own database, as its owner: what a door's `reset` puts back. */
  readonly run: (sqlText: string, params: unknown[]) => Promise<void>;
}

/** When the one file that moved was told, in the rows of the door for all old copies. */
const OLD_COPY_TOLD_AT = '2027-01-02T09:00:00.000Z';

/**
 * The rows that the press for all old copies needs before it enqueues (0058 T31), on the guard's running migration: one file
 * that moved, with both its copies. Called once, from each guard's `beforeAll`.
 */
export async function seedTheOldCopiesDoor(
  run: (sqlText: string, params: unknown[]) => Promise<void>,
  f: { readonly tenant: string; readonly active: string },
): Promise<void> {
  const [old, now] = ['c0'.repeat(32), 'c1'.repeat(32)];
  await run(
    `INSERT INTO item (tenant_id, mapping_id, domain, collection, natural_key, natural_key_hash, source_ref_href, content_hash, status,
                       moved_to_collection, moved_to_natural_key_hash, moved_recorded_at)
     VALUES ($1, $2, 'file', 'Photos', 'photos/1.jpg', $3, 'id:1', 'h:1', 'copied', 'Photos', $4, $5),
            ($1, $2, 'file', 'Photos', 'Photos/1.jpg', $4, 'id:1', 'h:1', 'copied', NULL, NULL, NULL)`,
    [f.tenant, f.active, old, now, OLD_COPY_TOLD_AT],
  );
}

/** The member every guard signs in as (`authenticate`'s stand-in in each). */
export const THE_MEMBER = 'tester';

/** The person the member is, in the scan door's rows (workplan 0188). */
const THE_MEMBERS_PERSON = '01880005-e29b-41d4-a716-446655440041';

/** An account of the member's that is in no migration, with a yes for its list (workplan 0188 §12). */
const THE_MEMBERS_ACCOUNT = '01880005-e29b-41d4-a716-446655440051';

/**
 * The rows the scan for the list of who writes needs before it enqueues
 * (workplan 0188 T5; ADR-0056), on the guard's running migration: the
 * migration is with the person the signed-in member is, it copies mail, the
 * first copy of that mail is in, and a yes is on record. And the switch is on
 * for this process. Called once, from each guard's `beforeAll`.
 */
export async function seedTheScanDoor(
  run: (sqlText: string, params: unknown[]) => Promise<void>,
  f: { readonly tenant: string; readonly active: string },
): Promise<void> {
  process.env.OWNPACE_WHO_WRITES = 'true';
  // The member, where the guard has not made one: a person names a member of the organisation.
  await run(
    `INSERT INTO tenant_member (tenant_id, user_id, email, role) VALUES ($1, $2, 'member@example.invalid', 'owner')
     ON CONFLICT (tenant_id, user_id) DO NOTHING`,
    [f.tenant, THE_MEMBER],
  );
  await run(`INSERT INTO person (id, tenant_id, display_name, user_id) VALUES ($1, $2, 'The member', $3)`, [
    THE_MEMBERS_PERSON,
    f.tenant,
    THE_MEMBER,
  ]);
  await run('INSERT INTO person_migration (mapping_id, person_id, tenant_id) VALUES ($1, $2, $3)', [
    f.active,
    THE_MEMBERS_PERSON,
    f.tenant,
  ]);
  await run(
    `INSERT INTO scope_selection (tenant_id, mapping_id, domain, included) VALUES ($1, $2, 'email', true)
     ON CONFLICT (mapping_id, domain) DO NOTHING`,
    [f.tenant, f.active],
  );
  await run(
    `INSERT INTO migration_status (tenant_id, mapping_id, domain, state, completed_at) VALUES ($1, $2, 'email', 'completed', now())
     ON CONFLICT (tenant_id, mapping_id, domain) DO UPDATE SET completed_at = now()`,
    [f.tenant, f.active],
  );
  await run(`INSERT INTO correspondent_list (tenant_id, anchor_id, mapping_id, consented_by, notice) VALUES ($1, $2, $2, $3, '2026-12-25')`, [
    f.tenant,
    f.active,
    THE_MEMBER,
  ]);

  // And the same door of a list made from an account (0188 §12): an account
  // mail is copied from, connected, in no migration, with the member's yes for
  // it. Its own switch is on for this process too.
  process.env.OWNPACE_WHO_WRITES_ACCOUNTS = 'true';
  await run(
    `INSERT INTO connection (id, tenant_id, role, kind, display_name, config, status, secret_ref)
     VALUES ($1, $2, 'source', 'imap', 'an account in no migration', $3::jsonb, 'connected', 'a-sealed-record')`,
    [
      THE_MEMBERS_ACCOUNT,
      f.tenant,
      JSON.stringify({ type: 'imap-oauth2', host: 'imap.old.example', port: 993, user: 'member@old.example' }),
    ],
  );
  await run(
    `INSERT INTO correspondent_list (tenant_id, anchor_id, connection_id, consented_by, notice) VALUES ($1, $2, $2, $3, '2026-12-26-account')`,
    [f.tenant, THE_MEMBERS_ACCOUNT, THE_MEMBER],
  );
}

/** The migration routes' path prefix, as the spec writes it. */
export const M = '/api/migrations/{mappingId}';

/**
 * The doors that enqueue a task on a person's press: eight on 2026-09-27, four
 * in each of the two migration routers, and a ninth since workplan 0188, the
 * scan for the list of who writes. The eleventh is the press for all old copies
 * of files that moved (0058 T31), and the twelfth *Start over* (0190 T6). A door added later is one more here.
 */
export function enqueueDoors(f: EnqueueFixture): readonly Door[] {
  const auditRows = () => f.count('SELECT count(*) AS n FROM audit_log WHERE tenant_id = $1', [f.tenant]);
  return [
    {
      name: 'Sync now',
      path: `/api/migrations/${f.active}/sync`,
      spec: `${M}/sync`,
      body: {},
      accepted: 202,
      task: 'run-delta-sync',
    },
    {
      name: 'a cutover’s preparation',
      path: `/api/migrations/${f.active}/cutover`,
      spec: `${M}/cutover`,
      body: {},
      accepted: 202,
      task: 'run-cutover',
    },
    {
      name: 'a discovery count',
      path: `/api/migrations/${f.active}/discover`,
      spec: `${M}/discover`,
      body: {},
      accepted: 202,
      task: 'run-discovery',
    },
    {
      name: 'Start, which activates the migration and runs its first pass',
      path: `/api/migrations/${f.draft}/start`,
      spec: `${M}/start`,
      accepted: 200,
      task: 'run-delta-sync',
      wrote: async () =>
        (await f.count(`SELECT count(*) AS n FROM mailbox_mapping WHERE id = $1 AND status <> 'paused'`, [f.draft])) +
        (await auditRows()),
    },
    {
      name: 'a verification',
      path: `/api/migrations/${f.active}/verify/start`,
      spec: `${M}/verify/start`,
      accepted: 202,
      task: 'run-verification',
      wrote: () => f.count('SELECT count(*) AS n FROM verification_run WHERE mapping_id = $1', [f.active]),
    },
    {
      name: 'a deletion followed through',
      path: `/api/migrations/${f.active}/deletions/${f.hash}/apply`,
      spec: `${M}/deletions/{hash}/apply`,
      accepted: 202,
      task: 'run-apply-deletion',
      wrote: async () =>
        (await f.count(`SELECT count(*) AS n FROM apply_receipt WHERE mapping_id = $1 AND action = 'deletion'`, [f.active])) +
        (await auditRows()),
    },
    {
      name: 'a relocation followed through',
      path: `/api/migrations/${f.active}/moves/${f.hash}/apply`,
      spec: `${M}/moves/{hash}/apply`,
      accepted: 202,
      task: 'run-apply-relocation',
      wrote: async () =>
        (await f.count(`SELECT count(*) AS n FROM apply_receipt WHERE mapping_id = $1 AND action = 'relocation'`, [f.active])) +
        (await auditRows()),
    },
    {
      // The eleventh (workplan 0058 T31). A pass carries out what it orders. Its rows are `seedTheOldCopiesDoor`'s.
      name: 'all old copies of files that moved',
      path: `/api/migrations/${f.active}/moves/old-copies`,
      spec: `${M}/moves/old-copies`,
      body: { count: 1, upTo: OLD_COPY_TOLD_AT },
      accepted: 202,
      task: 'run-delta-sync',
      wrote: async () =>
        (await f.count(`SELECT count(*) AS n FROM cursor WHERE mapping_id = $1 AND folder_path = $2`, [f.active, OLD_COPIES_ORDERED_KEY])) +
        (await auditRows()),
      // A press that went through leaves an order, and the next press would be answered with that one.
      reset: () => f.run('DELETE FROM cursor WHERE mapping_id = $1 AND folder_path = $2', [f.active, OLD_COPIES_ORDERED_KEY]),
    },
    {
      name: 'a confirmation pass',
      path: `/api/migrations/${f.active}/confirm`,
      spec: `${M}/confirm`,
      accepted: 202,
      task: 'run-confirmation',
    },
    {
      // The ninth (workplan 0188 T5): a person starts the scan that makes the
      // list of who writes to their mailbox. Its rows are `seedTheScanDoor`'s.
      name: 'a scan for the list of who writes to a mailbox',
      path: `/api/correspondents/${f.active}/scan`,
      spec: '/api/correspondents/{mappingId}/scan',
      accepted: 202,
      task: 'run-correspondent-scan',
      wrote: async () =>
        (await f.count(`SELECT count(*) AS n FROM correspondent_list WHERE anchor_id = $1 AND scan_state <> 'never'`, [f.active])) +
        (await auditRows()),
      // A press that went through leaves a scan under way, and the next press
      // would be told so: the row as it was before any scan.
      reset: () =>
        f.run(
          `UPDATE correspondent_list SET scan_state = 'never', scan_started_at = NULL, scan_touched_at = NULL,
                  scan_ended_at = NULL, stopped_because = NULL WHERE mapping_id = $1`,
          [f.active],
        ),
    },
    {
      // The tenth (workplan 0188 §12): the same scan, for a list made from an
      // account that is in no migration. Its rows are `seedTheScanDoor`'s too.
      name: 'a scan for the list of who writes, made from an account',
      path: `/api/correspondents/accounts/${THE_MEMBERS_ACCOUNT}/scan`,
      spec: '/api/correspondents/accounts/{accountId}/scan',
      accepted: 202,
      task: 'run-correspondent-scan',
      wrote: async () =>
        (await f.count(`SELECT count(*) AS n FROM correspondent_list WHERE connection_id = $1 AND scan_state <> 'never'`, [
          THE_MEMBERS_ACCOUNT,
        ])) + (await auditRows()),
      reset: () =>
        f.run(
          `UPDATE correspondent_list SET scan_state = 'never', scan_started_at = NULL, scan_touched_at = NULL,
                  scan_ended_at = NULL, stopped_because = NULL WHERE connection_id = $1`,
          [THE_MEMBERS_ACCOUNT],
        ),
    },
    {
      // The twelfth (workplan 0190 T6). One handler serves its three presses that ask for a pass. Of the kind whose rows are
      // `seedTheOldCopiesDoor`'s.
      name: 'a migration that starts over',
      path: `/api/migrations/${f.active}/start-over`,
      spec: `${M}/start-over`,
      body: { kinds: ['file'] },
      accepted: 202,
      task: 'run-delta-sync',
      wrote: async () =>
        (await f.count(`SELECT count(*) AS n FROM cursor WHERE mapping_id = $1 AND folder_path = $2 AND cursor_value <> ''`, [f.active, START_OVER_ORDERED_KEY])) +
        (await f.count(`SELECT count(*) AS n FROM mailbox_mapping WHERE id = $1 AND status = 'paused'`, [f.active])) +
        (await auditRows()),
      // A press that went through pauses the migration, and the next door of this list wants it running.
      reset: async () => {
        await f.run('DELETE FROM cursor WHERE mapping_id = $1 AND folder_path = $2', [f.active, START_OVER_ORDERED_KEY]);
        await f.run(`UPDATE mailbox_mapping SET status = 'active' WHERE id = $1`, [f.active]);
        await f.run(`UPDATE path_lifecycle SET state = 'active' WHERE mapping_id = $1 AND state = 'paused'`, [f.active]);
      },
    },
  ];
}

// ─── The sweep's reading of the source ─────────────────────────────────────

/** Every shipped source file under `dir`: tests, and this directory, are not the product. */
export function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) {
      return name === 'node_modules' || name === '__tests__' ? [] : sourceFiles(path);
    }
    return /\.ts$/.test(name) && !/\.test\.ts$/.test(name) ? [path] : [];
  });
}

/**
 * The code without its comments, so a comment that names a call is not
 * counted as one. Block comments, and lines that are only a comment; a
 * comment after code on the same line is kept, which can only count more.
 */
export function code(file: string): string {
  return readFileSync(file, 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');
}

// ─── The spec ────────────────────────────────────────────────────────────────

export type Schema = { readonly [key: string]: unknown };

/** Words that describe a value and do not constrain it. */
const ANNOTATIONS = new Set(['description', 'examples', 'example', 'format', 'title']);
/** Words this checker applies. Anything else fails loudly rather than passing unread. */
const CONSTRAINTS = new Set([
  '$ref', 'type', 'enum', 'required', 'properties', 'additionalProperties', 'oneOf', 'anyOf', 'allOf', 'items',
  // OpenAPI 3.0's `nullable: true`: null is allowed beside the type. Applied
  // below, first, so a null never reaches the type check it would fail.
  'nullable',
  // A string's shape, as JSON Schema reads it: unanchored unless the spec
  // anchors it, as a person's opaque account `ref` does (0153 T5 (b)).
  'pattern',
  // The least a number may be, as how many there are (0058 T31).
  'minimum',
]);

function typeOf(value: unknown): string {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'array';
  if (typeof value === 'number') return Number.isInteger(value) ? 'integer' : 'number';
  return typeof value;
}

/** A checker over one spec file. */
export interface SpecChecker {
  /** A `#/…` pointer into the spec. */
  resolve(ref: string): Schema;
  /**
   * Does `value` satisfy `schema`, by JSON Schema's own rules for the words
   * the spec's refusals use? `oneOf` is exactly one branch. A type given as a
   * list (`[string, 'null']`) admits any of them. Dependency-free: `ajv` is
   * not a dependency of this package, and these are the only words it has to
   * know.
   */
  satisfies(schema: Schema, value: unknown): boolean;
  /** The body schema a door's response documents, through a shared response when it names one. */
  responseSchema(door: Door, status: string): { raw: unknown; schema: Schema };
}

export function specChecker(specPath: string): SpecChecker {
  const spec = parse(readFileSync(specPath, 'utf8')) as Schema & {
    paths: Record<string, Record<string, { responses?: Record<string, Schema> } | undefined>>;
  };

  const resolve = (ref: string): Schema => {
    let at: unknown = spec;
    for (const part of ref.replace(/^#\//, '').split('/')) at = (at as Schema)[part];
    if (!at || typeof at !== 'object') throw new Error(`${ref} points at nothing in openapi.yaml`);
    return at as Schema;
  };

  const satisfies = (schema: Schema, value: unknown): boolean => {
    if (typeof schema.$ref === 'string') return satisfies(resolve(schema.$ref), value);
    for (const word of Object.keys(schema)) {
      if (!CONSTRAINTS.has(word) && !ANNOTATIONS.has(word)) {
        throw new Error(`this checker does not apply "${word}"; teach it before trusting its answer`);
      }
    }
    if (value === null && schema.nullable === true) return true;
    const branches = (word: string) => (schema[word] as Schema[] | undefined)?.filter((b) => satisfies(b, value));
    if (schema.oneOf && branches('oneOf')!.length !== 1) return false;
    if (schema.anyOf && branches('anyOf')!.length === 0) return false;
    if (schema.allOf && branches('allOf')!.length !== (schema.allOf as Schema[]).length) return false;
    if (schema.type !== undefined) {
      const allowed = Array.isArray(schema.type) ? (schema.type as string[]) : [schema.type as string];
      const actual = typeOf(value);
      if (!allowed.some((t) => t === actual || (t === 'number' && actual === 'integer'))) return false;
    }
    if (Array.isArray(schema.enum) && !schema.enum.includes(value)) return false;
    if (typeof schema.minimum === 'number' && typeof value === 'number' && value < schema.minimum) return false;
    if (typeof schema.pattern === 'string' && typeof value === 'string' && !new RegExp(schema.pattern, 'u').test(value)) {
      return false;
    }
    // Every element, for an array: the list of texts a refusal names (0139 T3).
    if (schema.items && Array.isArray(value) && !value.every((v) => satisfies(schema.items as Schema, v))) return false;
    if (typeOf(value) === 'object') {
      const record = value as Record<string, unknown>;
      const properties = (schema.properties ?? {}) as Record<string, Schema>;
      for (const key of (schema.required ?? []) as string[]) if (!(key in record)) return false;
      for (const [key, v] of Object.entries(record)) {
        if (properties[key]) {
          if (!satisfies(properties[key], v)) return false;
        } else if (schema.additionalProperties === false) {
          return false;
        }
      }
    }
    return true;
  };

  const responseSchema = (door: Door, status: string): { raw: unknown; schema: Schema } => {
    const method = door.method ?? 'post';
    const raw = spec.paths[door.spec]?.[method]?.responses?.[status];
    if (!raw) throw new Error(`${method.toUpperCase()} ${door.spec} documents no ${status}`);
    const response = typeof raw.$ref === 'string' ? resolve(raw.$ref) : raw;
    const content = response.content as Record<string, { schema?: Schema }> | undefined;
    const schema = content?.['application/json']?.schema;
    if (!schema) throw new Error(`${method.toUpperCase()} ${door.spec}'s ${status} has no JSON body`);
    return { raw, schema };
  };

  return { resolve, satisfies, responseSchema };
}
