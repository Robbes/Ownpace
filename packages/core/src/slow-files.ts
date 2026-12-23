// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A FILE TOO SLOW FOR ONE PASS (workplan 0143 T4, the half below the limit;
 * 2026-12-23).
 *
 * A managed pass is ended by its runner after an hour (`PASS_HARD_LIMIT_MS`),
 * and a file is copied in one go: there is no resume from an offset (0120).
 * One still being copied at that moment starts again from its first byte on
 * the next pass, and on every pass after it. Each took its hour, the file never
 * arrived, and nobody was told: a process that is killed records no failure.
 *
 * So shortly before the runner ends the pass, every file that has been copying
 * for half an hour and is not done is noted. The note is taken back when the
 * file ends by itself after all, copied or failed. A file noted in
 * {@link PASSES_A_FILE_GETS} passes is refused on the next one, before a byte is
 * read, and parked for a person (`fileTooSlow`).
 *
 * WHAT DOES NOT COUNT. A pass that something else ended, a deploy or a lack of
 * memory, was ended before the note is written. And a file that came up late in
 * its pass is passed over: it starts sooner in the next one, once the files
 * before it are copied.
 *
 * WHERE THE NOTE IS KEPT: among the migration's cursors, under a key no
 * collection can have, as a bin's scan keeps its place
 * (`discardedScanCursorKey`). It is worth what a cursor is worth (ADR-0020):
 * lost, it costs a few passes and nothing else. *Try again* clears the cursors,
 * so it gives the file its passes back.
 *
 * The appliance's passes have no deadline, since no runner ends them. Nothing
 * is noted there and nothing refused.
 */

import {
  log,
  PASS_HARD_LIMIT_MS,
  PASS_SOFT_DEADLINE_MS,
  type CursorStore,
  type MappingId,
  type TenantId,
} from '@openmig/shared';
import { fileTooSlow } from './largest-file.ts';

/** In how many passes a file may be cut off before a person decides. */
export const PASSES_A_FILE_GETS = 3;

/** A file that had less of a pass than this has not been shown to be too slow. */
const A_FAIR_TURN_MS = PASS_HARD_LIMIT_MS / 2;

/**
 * How long before the pass's hard limit the note is written. The worker ends a
 * run half a minute before that limit, counted from when the queue handed it
 * out, which is some seconds before the pass set its deadline.
 */
const NOTED_BEFORE_THE_LIMIT_MS = 2 * 60_000;

/** The files' own record in the cursor store: U+0001 cannot occur in a path (`discardedScanCursorKey`). */
const RECORD_KEY = '\u0001slow-files\u0001file';

export interface SlowFilesDeps {
  readonly tenantId: TenantId;
  readonly mappingId: MappingId;
  readonly cursors?: CursorStore;
  /** When the pass stops taking new work (`PassClock.deadline`); absent, nothing ends it. */
  readonly deadline?: number;
  readonly now?: () => number;
}

/** The files one pass is copying, and in how many passes before it each was cut off. */
export class SlowFiles {
  readonly #deps: SlowFilesDeps;
  readonly #now: () => number;
  readonly #timer: ReturnType<typeof setTimeout> | undefined;
  /** When each file now being read or written began, by its natural key. */
  readonly #copying = new Map<string, number>();
  /** In how many passes each was cut off. Read once, at the pass's first file. */
  #cutOff: Promise<Map<string, number>> | undefined;
  /** The record's writes, one after another: files are copied side by side, and share it. */
  #writing: Promise<void> = Promise.resolve();

  constructor(deps: SlowFilesDeps) {
    this.#deps = deps;
    this.#now = deps.now ?? Date.now;
    if (deps.deadline === undefined || !deps.cursors) return;
    const noteAt = deps.deadline + (PASS_HARD_LIMIT_MS - PASS_SOFT_DEADLINE_MS) - NOTED_BEFORE_THE_LIMIT_MS;
    this.#timer = setTimeout(() => void this.#noteTheUnfinished(), Math.max(0, noteAt - this.#now()));
    this.#timer.unref?.();
  }

  /** Before a file's first byte: throws `fileTooSlow` for one that has had its passes. */
  async refuseIfTooSlow(key: string, file: { readonly path: string; readonly size?: number }): Promise<void> {
    if (this.#timer === undefined || ((await this.#read()).get(key) ?? 0) < PASSES_A_FILE_GETS) return;
    await this.#forget(key);
    throw fileTooSlow(file.path, file.size, PASSES_A_FILE_GETS);
  }

  /**
   * One half of a file's copy, its `read` or its `write`, which the pass's end
   * may cut off. A half that failed, and a `write` that ended, was not cut off.
   */
  async copying<T>(half: 'read' | 'write', key: string, work: () => Promise<T>): Promise<T> {
    if (this.#timer === undefined) return work();
    this.#copying.set(key, this.#now());
    try {
      const done = await work();
      this.#copying.delete(key);
      if (half === 'write') await this.#forget(key);
      return done;
    } catch (err) {
      this.#copying.delete(key);
      await this.#forget(key);
      throw err;
    }
  }

  /** The pass is over, so there is nothing left to note. */
  stop(): void {
    clearTimeout(this.#timer);
  }

  async #noteTheUnfinished(): Promise<void> {
    const cutOff = await this.#read();
    const began = this.#now() - A_FAIR_TURN_MS;
    const slow = [...this.#copying].filter(([, since]) => since <= began);
    for (const [key] of slow) cutOff.set(key, (cutOff.get(key) ?? 0) + 1);
    if (slow.length > 0) await this.#write(cutOff);
  }

  async #forget(key: string): Promise<void> {
    const cutOff = await this.#read();
    if (cutOff.delete(key)) await this.#write(cutOff);
  }

  #read(): Promise<Map<string, number>> {
    return (this.#cutOff ??= this.#readOnce());
  }

  async #readOnce(): Promise<Map<string, number>> {
    const { cursors, tenantId, mappingId } = this.#deps;
    try {
      const kept: unknown = JSON.parse((await cursors!.get(tenantId, mappingId, RECORD_KEY))?.value ?? '{}');
      const counts = Object.entries((kept ?? {}) as Record<string, unknown>);
      return new Map(counts.filter((entry): entry is [string, number] => typeof entry[1] === 'number'));
    } catch (err) {
      log.warn('[sync] file: could not read which files were too slow for a pass, so none is refused for it:', err);
      return new Map();
    }
  }

  #write(cutOff: ReadonlyMap<string, number>): Promise<void> {
    const { cursors, tenantId, mappingId } = this.#deps;
    this.#writing = this.#writing.then(async () => {
      try {
        await cursors!.set(tenantId, mappingId, RECORD_KEY, { value: JSON.stringify(Object.fromEntries(cutOff)) });
      } catch (err) {
        // Worth a line and no more: the copy is what it was, and one pass is counted wrong.
        log.warn('[sync] file: could not note which files are too slow for a pass:', err);
      }
    });
    return this.#writing;
  }
}
