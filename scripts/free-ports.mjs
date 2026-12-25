// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * PORTS FOR A RUN THAT NOTHING ELSE WILL TAKE (E2E (self-hosted), 2026-12-25).
 *
 *   node scripts/free-ports.mjs STALWART_JMAP_PORT SELFHOST_PORT ... >> "$GITHUB_ENV"
 *
 * The self-hosted end-to-end run shares its machine with other work, so it
 * picks its ports when it starts. It used to ask the kernel for a free one:
 * bind port 0, read the number, close. The kernel answers from the range it
 * hands out by itself, `net.ipv4.ip_local_port_range`, and that is also the
 * range every OUTGOING connection gets its own port from.
 *
 * The appliance listens on the picked number inside its container too
 * (`deploy/selfhost/compose.yml` publishes `PORT:PORT`), and before it listens
 * it has connections of its own open, to its database. When one of them was
 * handed that same number, the appliance could not listen: `EADDRINUSE`, and
 * the run was red before any test (run #816's first attempt). Once in a few
 * thousand runs, and no code's fault.
 *
 * So the ports come from BELOW that range, where the kernel hands out nothing
 * by itself, on the machine or in a container: a number there is taken only by
 * something that asked for it by name, and each candidate is tried here before
 * it is given out.
 */

import net from 'node:net';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

/** Linux's range for the ports it hands out by itself, when nobody set another. */
export const DEFAULT_EPHEMERAL = Object.freeze({ low: 32768, high: 60999 });

/** The lowest number a run is given: above every well-known and registered service a machine is likely to run. */
export const LOWEST = 20000;

/** How many numbers the window must hold before a run picks from it. */
export const LEAST_ROOM = 1000;

/**
 * The range this machine hands out by itself, as `ip_local_port_range` says
 * it. Where that file cannot be read (no Linux), Linux's default: the
 * containers a run starts are Linux whatever the machine is.
 */
export function ephemeralRange(read = () => readFileSync('/proc/sys/net/ipv4/ip_local_port_range', 'utf8')) {
  let text;
  try {
    text = read();
  } catch {
    return DEFAULT_EPHEMERAL;
  }
  const [low, high] = text.trim().split(/\s+/).map(Number);
  if (!Number.isInteger(low) || !Number.isInteger(high) || low < 1 || high <= low) {
    throw new Error(`ip_local_port_range reads ${JSON.stringify(text.trim())}, which is no range of ports.`);
  }
  return { low, high };
}

/**
 * The numbers a run may be given: from `LOWEST` up to just under the lower of
 * this machine's range and Linux's default, which a container keeps whatever
 * the machine was set to.
 */
export function windowBelow(range) {
  const from = LOWEST;
  const to = Math.min(range.low, DEFAULT_EPHEMERAL.low) - 1;
  if (to - from + 1 < LEAST_ROOM) {
    throw new Error(
      `This machine hands out ports from ${range.low}, which leaves fewer than ${LEAST_ROOM} numbers ` +
        `from ${LOWEST} up for a run to pick from. Set net.ipv4.ip_local_port_range to start higher.`,
    );
  }
  return { from, to };
}

/** Whether nothing listens on this number, on any address of the machine. */
export function isFree(port) {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.once('error', () => resolve(false));
    server.listen({ port, host: '0.0.0.0', exclusive: true }, () => server.close(() => resolve(true)));
  });
}

/**
 * `count` different numbers from the window, each free when it was tried.
 * `random` and `free` are parameters so a test can say which numbers come up
 * and which are taken.
 */
export async function pickFreePorts(count, { window = windowBelow(ephemeralRange()), random = Math.random, free = isFree } = {}) {
  const size = window.to - window.from + 1;
  const picked = [];
  const tried = new Set();
  while (picked.length < count) {
    if (tried.size >= Math.min(size, 50 * count)) {
      throw new Error(
        `No ${count} free ports among ${tried.size} tried between ${window.from} and ${window.to}: ` +
          'something on this machine listens on most of that range.',
      );
    }
    const port = window.from + Math.floor(random() * size);
    if (tried.has(port)) continue;
    tried.add(port);
    if (await free(port)) picked.push(port);
  }
  return picked;
}

/** `NAME=port` lines, one for each name, in the order given: what `$GITHUB_ENV` takes. */
export async function namedPorts(names, options) {
  for (const name of names) {
    if (!/^[A-Z][A-Z0-9_]*$/.test(name)) throw new Error(`${JSON.stringify(name)} is no name for an environment variable.`);
  }
  if (new Set(names).size !== names.length) throw new Error('A name was given twice.');
  const ports = await pickFreePorts(names.length, options);
  return names.map((name, at) => `${name}=${ports[at]}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const names = process.argv.slice(2);
  if (names.length === 0) {
    console.error('Usage: node scripts/free-ports.mjs NAME [NAME ...]');
    process.exit(2);
  }
  try {
    console.log((await namedPorts(names)).join('\n'));
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}
