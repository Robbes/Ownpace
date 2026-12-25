// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * PORTS FOR A RUN THAT NOTHING ELSE WILL TAKE (E2E (self-hosted), 2026-12-25).
 *
 * The self-hosted end-to-end run picked its ports by asking the kernel for a
 * free one, which answers from the range every outgoing connection gets its
 * own port from. The appliance listens on the picked number inside its
 * container too, and when one of its own connections had been handed that
 * number it could not listen: `EADDRINUSE`, and run #816's first attempt was
 * red before any test.
 *
 * What these hold: a run's ports come from below that range, on a machine set
 * to the default and on one set otherwise; each is tried before it is given
 * out, against a real socket; no two names get the same one; and the workflow
 * runs this picker and asks the kernel for nothing.
 */

import { describe, it, expect } from 'vitest';
import net from 'node:net';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as parseYaml } from 'yaml';
import {
  DEFAULT_EPHEMERAL,
  LEAST_ROOM,
  LOWEST,
  ephemeralRange,
  isFree,
  namedPorts,
  pickFreePorts,
  windowBelow,
} from './free-ports.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

/** The numbers `random` gives, in turn, as places in a window. */
const comingUp = (window: { from: number; to: number }, ports: number[]) => {
  const size = window.to - window.from + 1;
  let at = 0;
  return () => {
    const port = ports[at++ % ports.length]!;
    return (port - window.from + 0.5) / size;
  };
};

describe('the range the kernel hands out by itself', () => {
  it('is read as the machine says it', () => {
    expect(ephemeralRange(() => '32768\t60999\n')).toEqual({ low: 32768, high: 60999 });
    expect(ephemeralRange(() => '49152 65535')).toEqual({ low: 49152, high: 65535 });
  });

  it('is Linux’s default where the machine has no such file: a run’s containers are Linux', () => {
    expect(
      ephemeralRange(() => {
        throw new Error('ENOENT');
      }),
    ).toEqual(DEFAULT_EPHEMERAL);
    expect(DEFAULT_EPHEMERAL).toEqual({ low: 32768, high: 60999 });
  });

  it.each(['', 'ten twenty', '60999 32768', '0 100'])('refuses %j, which is no range', (text) => {
    expect(() => ephemeralRange(() => text)).toThrow(/no range of ports/);
  });
});

describe('the numbers a run may be given', () => {
  it('end just under the range, on a machine set to the default', () => {
    expect(windowBelow({ low: 32768, high: 60999 })).toEqual({ from: LOWEST, to: 32767 });
  });

  it('end under Linux’s default too where the machine’s own range starts higher: a container keeps the default', () => {
    expect(windowBelow({ low: 49152, high: 65535 })).toEqual({ from: LOWEST, to: 32767 });
  });

  it('end under the machine’s range where that starts lower', () => {
    expect(windowBelow({ low: 25000, high: 60999 })).toEqual({ from: LOWEST, to: 24999 });
  });

  it('are refused with the reason where the machine leaves no room below its range', () => {
    expect(() => windowBelow({ low: LOWEST + LEAST_ROOM - 1, high: 60999 })).toThrow(/hands out ports from/);
    expect(windowBelow({ low: LOWEST + LEAST_ROOM, high: 60999 })).toEqual({ from: LOWEST, to: LOWEST + LEAST_ROOM - 1 });
  });
});

describe('picking', () => {
  const window = { from: 20000, to: 20999 };

  it('gives none from the range a connection of the appliance’s own could be handed', async () => {
    const ports = await pickFreePorts(40);
    expect(ports).toHaveLength(40);
    expect(new Set(ports).size).toBe(40);
    for (const port of ports) {
      expect(port).toBeGreaterThanOrEqual(LOWEST);
      expect(port).toBeLessThan(DEFAULT_EPHEMERAL.low);
    }
  });

  it('passes over a number that is taken, and gives no number twice', async () => {
    const asked: number[] = [];
    const ports = await pickFreePorts(3, {
      window,
      random: comingUp(window, [20010, 20010, 20020, 20030, 20030, 20040]),
      free: async (port) => {
        asked.push(port);
        return port !== 20020;
      },
    });
    expect(ports).toEqual([20010, 20030, 20040]);
    // Each number is tried once, the taken one included.
    expect(asked).toEqual([20010, 20020, 20030, 20040]);
  });

  it('says so, and gives nothing, where the window is taken', async () => {
    await expect(pickFreePorts(2, { window, free: async () => false })).rejects.toThrow(/No 2 free ports among \d+ tried/);
  });

  it('tries a number against a real socket: taken while something listens on it, free again after', async () => {
    const [port] = await pickFreePorts(1);
    const server = net.createServer();
    await new Promise<void>((resolve) => server.listen(port!, '127.0.0.1', resolve));
    try {
      expect(await isFree(port!)).toBe(false);
      // The picker passes it over, asked for exactly that number first.
      const window = { from: port!, to: port! + 50 };
      const [next] = await pickFreePorts(1, { window, random: comingUp(window, [port!, port! + 1, port! + 2, port! + 3]) });
      expect(next).not.toBe(port);
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
    expect(await isFree(port!)).toBe(true);
  });

  it('answers a line for each name, as $GITHUB_ENV takes them', async () => {
    const lines = await namedPorts(['SELFHOST_PORT', 'DEV_NEXTCLOUD_PORT'], {
      window,
      random: comingUp(window, [20100, 20200]),
      free: async () => true,
    });
    expect(lines).toEqual(['SELFHOST_PORT=20100', 'DEV_NEXTCLOUD_PORT=20200']);
  });

  it('refuses a name that is no variable’s, and the same name twice, before it picks', async () => {
    const never = { free: async () => expect.fail('picked before the names were read') as never };
    await expect(namedPorts(['selfhost port'], never)).rejects.toThrow(/no name for an environment variable/);
    await expect(namedPorts(['A_PORT', 'A_PORT'], never)).rejects.toThrow(/given twice/);
  });
});

describe('the self-hosted end-to-end run', () => {
  const text = readFileSync(join(ROOT, '.github/workflows/e2e.yml'), 'utf8');
  const workflow = parseYaml(text) as { jobs: Record<string, { steps: Array<{ name?: string; run?: string }> }> };
  const steps = Object.values(workflow.jobs).flatMap((job) => job.steps);
  const pick = steps.filter((step) => step.name === 'Pick free host ports');

  it('picks its ports with this picker, once, and hands them to the steps after it', () => {
    expect(pick).toHaveLength(1);
    const run = pick[0]!.run!;
    expect(run).toContain('node scripts/free-ports.mjs ');
    expect(run).toContain('>> "$GITHUB_ENV"');
  });

  it('asks for the five ports the run publishes, and every port a step reads from the job’s environment is one of them', () => {
    const asked = /node scripts\/free-ports\.mjs ([A-Z0-9_ ]+)\)/.exec(pick[0]!.run!)![1]!.trim().split(/\s+/);
    expect([...asked].sort()).toEqual(
      ['DEV_NEXTCLOUD_PORT', 'SELFHOST_PORT', 'SELFHOST_UPGRADE_PORT', 'STALWART_IMAPS_PORT', 'STALWART_JMAP_PORT'].sort(),
    );
    const readFromTheJob = new Set([...text.matchAll(/\$\{\{\s*env\.([A-Z0-9_]*_PORT)\s*\}\}/g)].map((m) => m[1]!));
    expect(readFromTheJob.size).toBeGreaterThan(0);
    for (const name of readFromTheJob) expect(asked, `a step reads env.${name}, which the picker is not asked for`).toContain(name);
  });

  it('asks the kernel for no port: nothing binds port 0 any more', () => {
    expect(text).not.toMatch(/listen\(\s*0\b/);
  });
});
