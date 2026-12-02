// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * The carry-over's own process (workplan 0181 §3.2): what the start runs, with
 * Node, when its database directory was made by PostgreSQL 18.
 *
 *   node pglite-carry-over-child.ts '<CarryOverInput as JSON>'
 *
 * It says what it does line by line on its output, which the start logs, and
 * ends with one line that starts with `CARRY_OVER_RESULT`: the summary, or why
 * it failed. Those lines are what it answers, not a log of it, so they go to
 * stdout as they are; the start puts them through its logger. In the payload it is `carry-over.mjs`, beside `appliance.mjs`
 * (`scripts/package-appliance.mjs`).
 *
 * It ends when the start does: a start stopped mid-way (a container stopped,
 * a service ended) closes this process's channel, and a carry-over nobody
 * waits for must not go on writing in a work area the next start removes.
 */

import { carryOver, whyItFailed, type CarryOverInput } from './pglite-carry-over.ts';
import { CARRY_OVER_RESULT } from './pglite-directory.ts';

/** One line of this program's answer, to the start that reads it. */
const answer = (line: string): void => {
  process.stdout.write(`${line}\n`);
};

process.on('disconnect', () => {
  answer('[pglite] the start that began this carry-over ended; stopping it');
  process.exit(3);
});

const input = JSON.parse(process.argv[2] ?? 'null') as CarryOverInput | null;
if (!input || typeof input.from !== 'string') {
  answer(`${CARRY_OVER_RESULT}${JSON.stringify({ ok: false, reason: 'it was started without what to carry over' })}`);
  process.exit(2);
}

try {
  const summary = await carryOver(input, answer);
  answer(`${CARRY_OVER_RESULT}${JSON.stringify({ ok: true, summary })}`);
  process.exitCode = 0;
} catch (err) {
  // The start logs it: a database error's message can quote a row's values (0168), so not those.
  answer(`${CARRY_OVER_RESULT}${JSON.stringify({ ok: false, reason: whyItFailed(err) })}`);
  process.exitCode = 1;
}
// The channel to the start would keep this process alive. Ours to close now, not the start's
// going away.
process.removeAllListeners('disconnect');
if (process.connected) process.disconnect?.();
