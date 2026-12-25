// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * Types for the picker of a run's ports, so its test can import it.
 *
 * `.mjs`, as the workflow runs it with `node` before anything is installed.
 */

export interface PortRange {
  readonly low: number;
  readonly high: number;
}
export interface PortWindow {
  readonly from: number;
  readonly to: number;
}
export interface PickOptions {
  readonly window?: PortWindow;
  readonly random?: () => number;
  readonly free?: (port: number) => Promise<boolean>;
}

export declare const DEFAULT_EPHEMERAL: PortRange;
export declare const LOWEST: number;
export declare const LEAST_ROOM: number;
export declare function ephemeralRange(read?: () => string): PortRange;
export declare function windowBelow(range: PortRange): PortWindow;
export declare function isFree(port: number): Promise<boolean>;
export declare function pickFreePorts(count: number, options?: PickOptions): Promise<number[]>;
export declare function namedPorts(names: readonly string[], options?: PickOptions): Promise<string[]>;
