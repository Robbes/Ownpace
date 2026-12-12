// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * EVERY STORED CREDENTIAL ONTO THE CURRENT KEY: `operator.sh secrets rotate`
 * (workplan 0186 T3, §5; ADR-0037 decision 4).
 *
 * A rotation moves the current key to `SECRET_ENCRYPTION_KEY_PREVIOUS` and
 * puts a new one in `SECRET_ENCRYPTION_KEY` (`rotate-secret-key.sh begin`).
 * From then on every ordinary write is format 2 under the new key. This job
 * moves the rest: every row of every column in `SECRET_SITES` that is format
 * 1 (under either key) or format 2 under the previous key is read and written
 * again, format 2 under the current key. Rows are moved by this job and by
 * every ordinary write, never on read (0186 decision 2).
 *
 * ## One row, one transaction, under the row's lock
 *
 * For each column, the ids in batches of 100 in id order, and for each id:
 *
 *  1. `SELECT … FOR UPDATE`: the lock a Cirrux refresh takes before it reads
 *     its token (ADR-0052). A refresh in flight stores its successor first,
 *     and this job then reads that; a refresh that starts while this job
 *     holds the row waits, and reads what this job wrote.
 *  2. A row already format 2 under the current key is left as it is: the job
 *     is idempotent, and run again after a stop it carries on.
 *  3. Otherwise decrypt through the dispatcher, encrypt under the current key,
 *     and write it by an UPDATE that compares the value it read, as ADR-0052's
 *     write-back does. Under the lock the compare cannot fail; it is there for
 *     a writer that ever forgets the lock, and a mismatch writes nothing and
 *     is counted *changed underneath*: run the job again.
 *  4. The column keeps its shape: a text column stays a JSON string; the
 *     legacy jsonb column stays a bare envelope, or keeps
 *     `SecretStore`'s `{encrypted, encryptedAt}` wrapper if it had one.
 *  5. A row neither key reads (or a later format, or not an envelope) is left
 *     exactly as it was and listed, with `secret-readability`'s verdict and
 *     remedy.
 *
 * A stop (Ctrl-C, a dropped connection, a restart) leaves every row either
 * moved or untouched, since each is its own transaction; both keys are still
 * held, so everything still reads. Run it again.
 *
 * ## What it says
 *
 * Per column: rows seen, moved, already on the current key, changed
 * underneath, gone since listed, and the id and label of each row it could
 * not read. The key ids, never a key. It exits non-zero while a readable row
 * is left behind (changed underneath, or a stop). No plaintext is held past
 * the encrypt that follows its decrypt, and nothing it prints carries a
 * plaintext or a ciphertext.
 */

import {
  decryptSecretNamingKey,
  encryptSecret,
  heldKeyIds,
  type EncryptedSecret,
} from '@openmig/core/secrets';
import {
  SECRET_SITES,
  envelopeIn,
  unreadableEntry,
  verdictOfFailure,
  type SecretSite,
  type SecretVerdict,
  type StoredRef,
  type UnreadableSecret,
} from './secret-readability.ts';

/** What the job does with one row. */
export type RowPlan =
  /** Format 2 under the current key already: left as it is. */
  | { readonly kind: 'already' }
  /** Read under a held key: `next` is the same credential, format 2 under the current key, in the column's shape. */
  | { readonly kind: 'move'; readonly next: StoredRef }
  /** No held key reads it: left exactly as it was. */
  | { readonly kind: 'unreadable'; readonly verdict: Exclude<SecretVerdict, 'readable'> };

/**
 * Decide one row. The plaintext lives between the decrypt and the encrypt on
 * the two lines that need it, and nowhere else.
 *
 * @throws Error if no current key is held, or a held key is malformed
 */
export function planRow(site: SecretSite, ref: StoredRef, env: NodeJS.ProcessEnv = process.env): RowPlan {
  const held = heldKeyIds(env);
  if (!held.current) {
    throw new Error('SECRET_ENCRYPTION_KEY is not set: there is no current key to move the rows onto.');
  }
  let envelope: EncryptedSecret;
  try {
    envelope = envelopeIn(ref);
  } catch {
    return { kind: 'unreadable', verdict: 'malformed' };
  }
  if (envelope.v === 2 && envelope.k === held.current) return { kind: 'already' };

  let sealed: EncryptedSecret;
  try {
    sealed = encryptSecret(decryptSecretNamingKey(envelope).plaintext);
  } catch (error) {
    return { kind: 'unreadable', verdict: verdictOfFailure(error) };
  }

  if (site.stored === 'text') return { kind: 'move', next: JSON.stringify(sealed) };
  // The jsonb column: as the driver handed it over, a bare envelope or the wrapper.
  const wrapped = ref !== null && typeof ref === 'object' && 'encrypted' in ref;
  return {
    kind: 'move',
    next: wrapped ? { encrypted: sealed, encryptedAt: new Date().toISOString() } : sealed,
  };
}

/**
 * What the sweep asks of the database, so it can be proved without one and
 * run against Postgres (`pgRotationDatabase`) unchanged.
 */
export interface RotationDatabase {
  /** The next `limit` ids of the site's non-null rows after `after`, in id order. */
  idsAfter(at: string, after: string | null, limit: number): Promise<string[]>;
  /**
   * One transaction: the row read under its lock (null when it is gone or
   * empty now), `work` run with it, and `write` storing `next` only if the
   * row still holds what was read, answering whether it did.
   */
  underLock<T>(
    at: string,
    id: string,
    work: (ref: StoredRef | null, write: (next: StoredRef) => Promise<boolean>) => Promise<T>,
  ): Promise<T>;
  /** The row's label, as `operator.sh secrets` says it. */
  labelOf(at: string, id: string): Promise<string>;
}

/** One column's counts. */
export interface SiteRotation {
  readonly at: string;
  seen: number;
  moved: number;
  already: number;
  changedUnderneath: number;
  /** Deleted, or emptied, between the batch's listing and the row's lock: nothing to move. */
  gone: number;
  readonly unreadable: UnreadableSecret[];
}

export interface RotationReport {
  readonly sites: readonly SiteRotation[];
  /** Stopped before the last row, by the signal. */
  readonly stopped: boolean;
  /** Readable rows not on the current key: changed underneath. Run again. */
  readonly leftBehind: number;
}

export interface RotationOptions {
  readonly batchSize?: number;
  /** Checked between rows: an abort ends the sweep after the row in hand. */
  readonly signal?: AbortSignal;
  /** Called after each row's transaction (tests: a stop at a chosen row). */
  readonly afterRow?: (at: string, id: string) => void;
  /** Called under a row's lock, before its write (tests: a race held open). */
  readonly underLock?: (at: string, id: string) => Promise<void>;
  readonly sites?: readonly SecretSite[];
  readonly env?: NodeJS.ProcessEnv;
}

export const ROTATION_BATCH = 100;

/** Move every row onto the current key. */
export async function rotateSecrets(db: RotationDatabase, options: RotationOptions = {}): Promise<RotationReport> {
  const { batchSize = ROTATION_BATCH, signal, afterRow, underLock, sites = SECRET_SITES, env = process.env } = options;
  if (!heldKeyIds(env).current) {
    throw new Error('SECRET_ENCRYPTION_KEY is not set: there is no current key to move the rows onto.');
  }
  const report: SiteRotation[] = [];
  let stopped = false;
  for (const site of sites) {
    const tally: SiteRotation = { at: site.at, seen: 0, moved: 0, already: 0, changedUnderneath: 0, gone: 0, unreadable: [] };
    report.push(tally);
    if (stopped) continue;
    let after: string | null = null;
    sweep: for (;;) {
      const ids = await db.idsAfter(site.at, after, batchSize);
      if (ids.length === 0) break;
      for (const id of ids) {
        if (signal?.aborted) {
          stopped = true;
          break sweep;
        }
        after = id;
        const outcome = await db.underLock(site.at, id, async (ref, write) => {
          if (ref === null) return 'gone' as const;
          const plan = planRow(site, ref, env);
          if (plan.kind !== 'move') return plan;
          await underLock?.(site.at, id);
          return (await write(plan.next)) ? ('moved' as const) : ('changed' as const);
        });
        if (outcome === 'gone') {
          tally.gone += 1;
        } else {
          tally.seen += 1;
          if (outcome === 'moved') tally.moved += 1;
          else if (outcome === 'changed') tally.changedUnderneath += 1;
          else if (outcome.kind === 'already') tally.already += 1;
          else tally.unreadable.push(unreadableEntry(site, id, await db.labelOf(site.at, id), outcome.verdict));
        }
        afterRow?.(site.at, id);
      }
    }
  }
  const leftBehind = report.reduce((n, s) => n + s.changedUnderneath, 0);
  return { sites: report, stopped, leftBehind };
}

/**
 * What `operator.sh secrets rotate` prints: counts, ids and labels, the key
 * ids, never a key or a value.
 */
export function rotationSummary(report: RotationReport, env: NodeJS.ProcessEnv): string[] {
  const held = heldKeyIds(env);
  const lines: string[] = [];
  for (const s of report.sites) {
    lines.push(
      `${s.at}: ${s.seen} row(s): moved ${s.moved}, already under the current key ${s.already}, ` +
        `changed underneath ${s.changedUnderneath}, unreadable ${s.unreadable.length}` +
        (s.gone > 0 ? `, gone since listed ${s.gone}` : ''),
    );
    for (const bad of s.unreadable) {
      lines.push(`  ${bad.verdict}  ${bad.label}`, `      ${bad.id}`, `      → ${bad.remedy}`);
    }
  }
  const unreadable = report.sites.reduce((n, s) => n + s.unreadable.length, 0);
  if (report.stopped) {
    lines.push('', 'Stopped after the row in hand. Every row is either moved or as it was, and both keys still read them: run it again to carry on.');
  } else if (report.leftBehind > 0) {
    lines.push(
      '',
      `${report.leftBehind} readable row(s) changed while the job held them and were not moved: run it again.`,
    );
  } else {
    lines.push(
      '',
      `Every readable row is format 2 under the current key ${held.current ?? '(none)'}` +
        (unreadable > 0 ? `; ${unreadable} row(s) no held key reads were left as they were, listed above.` : '.'),
      'Then `./deploy/compose/operator.sh secrets` shows it by format and key, without decrypting.',
    );
  }
  return lines;
}

/** A table or column name from `SECRET_SITES`, checked before it goes into SQL. */
function identifiers(at: string): { table: string; column: string } {
  const [table, column] = at.split('.');
  if (!table || !column || !/^[a-z_]+$/.test(table) || !/^[a-z_]+$/.test(column)) {
    throw new Error(`Not a table.column of SECRET_SITES: ${at}`);
  }
  return { table, column };
}

/** The part of a `pg` pool the job uses: a client per row's transaction. */
interface PgClientLike {
  query<R extends object = Record<string, unknown>>(text: string, params?: unknown[]): Promise<{ rows: R[]; rowCount: number | null }>;
  release(): void;
}
interface PgPoolLike {
  connect(): Promise<PgClientLike>;
  query<R extends object = Record<string, unknown>>(text: string, params?: unknown[]): Promise<{ rows: R[] }>;
}

/**
 * `RotationDatabase` over Postgres: the owner connection, which row security
 * does not hold (`requireCrossTenantSight` checks that first).
 */
export function pgRotationDatabase(pool: PgPoolLike, sites: readonly SecretSite[] = SECRET_SITES): RotationDatabase {
  const siteAt = (at: string): SecretSite => {
    const site = sites.find((s) => s.at === at);
    if (!site) throw new Error(`Not a site: ${at}`);
    return site;
  };
  return {
    async idsAfter(at, after, limit) {
      const { table, column } = identifiers(at);
      const { rows } = await pool.query<{ id: string }>(
        `SELECT id::text AS id FROM ${table}
          WHERE ${column} IS NOT NULL AND ($1::uuid IS NULL OR id > $1::uuid)
          ORDER BY id LIMIT $2`,
        [after, limit],
      );
      return rows.map((r) => r.id);
    },

    async underLock(at, id, work) {
      const { table, column } = identifiers(at);
      const jsonb = siteAt(at).stored === 'jsonb';
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        // THE LOCK a refresh takes (ADR-0052), before the value is read.
        const { rows } = await client.query<{ ref: StoredRef | null }>(
          `SELECT ${column} AS ref FROM ${table} WHERE id = $1::uuid FOR UPDATE`,
          [id],
        );
        const read = rows[0]?.ref ?? null;
        const result = await work(read, async (next) => {
          // THE COMPARE, on the value read under the lock.
          const cast = jsonb ? '::jsonb' : '';
          const written = await client.query(
            `UPDATE ${table} SET ${column} = $2${cast} WHERE id = $1::uuid AND ${column} = $3${cast}`,
            [id, jsonb ? JSON.stringify(next) : next, jsonb ? JSON.stringify(read) : read],
          );
          return written.rowCount === 1;
        });
        await client.query('COMMIT');
        return result;
      } catch (error) {
        await client.query('ROLLBACK').catch(() => undefined);
        throw error;
      } finally {
        client.release();
      }
    },

    async labelOf(at, id) {
      const { rows } = await pool.query<{ label: string }>(
        `SELECT label FROM (${siteAt(at).find}) AS f WHERE f.id = $1`,
        [id],
      );
      return rows[0]?.label ?? `(row ${id})`;
    },
  };
}
