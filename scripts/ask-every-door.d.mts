// Copyright 2027 The Ownpace authors (Apache-2.0)

/**
 * Types for the search of every door, so its guard can import it. `.mjs` like
 * the scan beside it: it runs with `node`, with no type stripping asked for.
 */

export declare const ODD: ReadonlyArray<string>;
export declare const NUMBERS: ReadonlyArray<number>;

export interface Operation {
  readonly method: string;
  readonly path: string;
  readonly parameters: ReadonlyArray<Record<string, unknown>>;
  readonly requestBody?: unknown;
}

export declare function randomOf(seed: number): () => number;
export declare function resolved(schema: unknown, description: unknown): Record<string, unknown>;
export declare class Shown {
  learn(value: unknown, key?: string): void;
  of(key: string): ReadonlyArray<string>;
}
export declare function maker(
  description: unknown,
  random: () => number,
  shown?: Shown,
): {
  requestOf(operation: Operation, idFor?: (name: string, path: string) => string | undefined): { method: string; url: string; headers: Record<string, string>; body: string | undefined };
  valueOf(schema: unknown, how?: { key?: string; right?: boolean; depth?: number }): unknown;
  spoiled<T>(value: T): T;
};
export declare function operationsOf(description: unknown): Operation[];
export declare function askable(base: string): string;
export declare function isFault(operation: Pick<Operation, 'method' | 'path'>, status: number): boolean;

export interface FaultFound {
  readonly operation: string;
  readonly status: number;
  readonly times: number;
  readonly url: string;
  readonly body: string | null;
  readonly answer: string;
}
export declare function askEveryDoor(how: {
  readonly base: string;
  readonly description: unknown;
  readonly token?: string;
  readonly seed?: number;
  readonly each?: number;
  readonly only?: string;
  readonly close?: boolean;
  readonly idsOf?: () => Promise<Record<string, ReadonlyArray<string>>>;
}): Promise<{
  readonly faults: FaultFound[];
  readonly answers: ReadonlyMap<number, number>;
  readonly operations: number;
  readonly neverThrough: ReadonlyArray<{ readonly operation: string; readonly mostly: string }>;
}>;
export declare function underItsReference(answer: string, log: string): string[];
export declare function optionsOf(args: ReadonlyArray<string>): { seed: number; each: number; only: string; close: boolean; doors: boolean };
