// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * The carry-over's own process (workplan 0181 §3.2): what the start runs, with
 * Node, when its database directory was made by PostgreSQL 18.
 *
 *   node pglite-carry-over-child.ts '<CarryOverInput as JSON>'
 *
 * It says what it does line by line on its output, which the start logs, and
 * ends with one line that starts with `CARRY_OVER_RESULT`: the summary, or why
 * it failed. In the payload it is `carry-over.mjs`, beside `appliance.mjs`
 * (`scripts/package-appliance.mjs`).
 *
 * It ends when the start does: a start stopped mid-way (a container stopped,
 * a service ended) closes this process's channel, and a carry-over nobody
 * waits for must not go on writing in a work area the next start removes.
 */

import { carryOver, type CarryOverInput } from './pglite-carry-over.ts';
import { CARRY_OVER_RESULT } from './pglite-directory.ts';

process.on('disconnect', () => {
  console.log('[pglite] the start that began this carry-over ended; stopping it');
  process.exit(3);
});

const input = JSON.parse(process.argv[2] ?? 'null') as CarryOverInput | null;
if (!input || typeof input.from !== 'string') {
  console.log(`${CARRY_OVER_RESULT}${JSON.stringify({ ok: false, reason: 'it was started without what to carry over' })}`);
  process.exit(2);
}

try {
  const summary = await carryOver(input, (line) => console.log(line));
  console.log(`${CARRY_OVER_RESULT}${JSON.stringify({ ok: true, summary })}`);
  process.exitCode = 0;
} catch (err) {
  const reason = err instanceof Error ? err.message : String(err);
  console.log(`${CARRY_OVER_RESULT}${JSON.stringify({ ok: false, reason })}`);
  process.exitCode = 1;
}
// The channel to the start would keep this process alive. Ours to close now, not the start's
// going away.
process.removeAllListeners('disconnect');
if (process.connected) process.disconnect?.();
