// Copyright 2026 The Ownpace authors (Apache-2.0)
import { beforeItStartedOverKey, bytesToCopyAgain, isACollectionsCursor, STARTED_OVER_KEY, STAYS_WHEN_ALL_STARTS_OVER, type CursorStore, type SyncCursor, type TenantId, type MappingId } from '@openmig/shared';
import type { PgDatabase } from './db.ts';
import { eq, and, ne, notInArray, sql } from 'drizzle-orm';
import * as schemaPg from './schema-pg.ts';

/**
 * SQL-backed cursor store for PostgreSQL.
 * Persists per-folder cursors for incremental sync.
 */
export class PgCursorStore implements CursorStore {
  private readonly db: PgDatabase;

  constructor(db: PgDatabase) {
    this.db = db;
  }

  async get(
    tenantId: TenantId,
    mappingId: MappingId,
    folderPath: string,
  ): Promise<SyncCursor | undefined> {
    const result = await this.db
      .select({ cursorValue: schemaPg.cursor.cursorValue })
      .from(schemaPg.cursor)
      .where(
        and(
          eq(schemaPg.cursor.tenantId, tenantId),
          eq(schemaPg.cursor.mappingId, mappingId),
          eq(schemaPg.cursor.folderPath, folderPath),
        ),
      )
      .limit(1);

    if (result.length === 0) {
      return undefined;
    }

    return { value: result[0]!.cursorValue };
  }

  /**
   * Drop every cursor for a mapping so the next pass lists in full.
   *
   * Cursors are non-authoritative (ADR-0020): losing one forces a re-scan that
   * is still idempotent, never a re-copy.
   *
   * BUT FOR ONE THING, THAT IT STARTED OVER (workplan 0190, 2027-01-02). That is no place that was reached, and it is true of the new account's
   * bin whoever the old account turns out to be. Dropped, as where somebody put the old account's address right after starting over, the mail
   * that we had put in that bin counted as there already. Then the bin was emptied.
   *
   * With it stands how much may be copied again without being counted. A removal writes that in its own entry, and the next pass takes it over from
   * there. So it is taken over first. Else an owner whose address was put right before that pass paid twice for what had been taken out.
   */
  async clear(tenantId: TenantId, mappingId: MappingId): Promise<void> {
    const { cursor } = schemaPg;
    await bytesToCopyAgain({ cursors: this, tenantId, mappingId });
    await this.db.delete(cursor).where(and(eq(cursor.tenantId, tenantId), eq(cursor.mappingId, mappingId), ne(cursor.folderPath, STARTED_OVER_KEY)));
  }

  /**
   * What *Try again* does (`CursorStore.startOver`): each collection's cursor goes beside its own, where the next pass finds it, what is
   * no cursor at all stays (`STAYS_WHEN_ALL_STARTS_OVER`), and the rest is dropped. Of one that starts over already, the cursor that stands there is from
   * before this one, and stays.
   */
  async startOver(tenantId: TenantId, mappingId: MappingId): Promise<void> {
    const { cursor } = schemaPg;
    const ofThisOne = and(eq(cursor.tenantId, tenantId), eq(cursor.mappingId, mappingId));
    const all = await this.db.select({ key: cursor.folderPath, cursorValue: cursor.cursorValue }).from(cursor).where(ofThisOne);
    const beside = all.filter(({ key }) => isACollectionsCursor(key)).map(({ key, cursorValue }) => ({ folderPath: beforeItStartedOverKey(key), cursorValue }));
    if (beside.length > 0) {
      await this.db
        .insert(cursor)
        .values(beside.map((one) => ({ id: sql`gen_random_uuid()`, tenantId, mappingId, ...one, updatedAt: sql`now()` })))
        .onConflictDoNothing({ target: [cursor.tenantId, cursor.mappingId, cursor.folderPath] });
    }
    await this.db
      .delete(cursor)
      .where(and(ofThisOne, sql`NOT starts_with(${cursor.folderPath}, ${beforeItStartedOverKey('')})`, notInArray(cursor.folderPath, [...STAYS_WHEN_ALL_STARTS_OVER])));
  }

  /** One folder's cursor, and no other's (`CursorStore.forget`). */
  async forget(tenantId: TenantId, mappingId: MappingId, folderPath: string): Promise<void> {
    await this.db
      .delete(schemaPg.cursor)
      .where(
        and(
          eq(schemaPg.cursor.tenantId, tenantId),
          eq(schemaPg.cursor.mappingId, mappingId),
          eq(schemaPg.cursor.folderPath, folderPath),
        ),
      );
  }

  async set(
    tenantId: TenantId,
    mappingId: MappingId,
    folderPath: string,
    cursor: SyncCursor,
  ): Promise<void> {
    await this.db
      .insert(schemaPg.cursor)
      .values({
        id: sql`gen_random_uuid()`,
        tenantId,
        mappingId,
        folderPath,
        cursorValue: cursor.value,
        updatedAt: sql`now()`,
      })
      .onConflictDoUpdate({
        target: [schemaPg.cursor.tenantId, schemaPg.cursor.mappingId, schemaPg.cursor.folderPath],
        set: {
          cursorValue: cursor.value,
          updatedAt: sql`now()`,
        },
      });
  }
}
