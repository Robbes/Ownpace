// Copyright 2026 The Ownpace authors (Apache-2.0)
//
// THREE SCANS UNDER ONE MESSAGE-ID (workplan 0092 T17), in a real appliance, from
// a real Stalwart's one account to the other.
//
// A scanner can give every scan the same Message-ID. Of three scans in one folder
// the first arrived, and nobody was told of the others. Walked here as their owner
// walks it, and looked at over IMAP, never by the appliance's own word:
//
//   1. three scans come in, each of them read: all three are in the new inbox;
//   2. one is marked unread: that one alone is unread there;
//   3. another is thrown away: the page with what was deleted in the old account asks
//      about that one, by its own name, and about none of the two that are still there;
//   4. *Delete it here too*: that one goes, and the other two stay. Nothing is asked
//      any more, and no later pass brings it back.
//
// The Message-ID is this run's own, so nothing else here reads or counts these.
//
// PREREQUISITES: same running stack as selfhost-restart-resume.e2e.test.ts,
// which MUST have run to completion first.

import { describe, it, expect } from 'vitest';
import { execFileSync } from 'node:child_process';
import {
  MAIN_MAPPING_ID,
  PASS_WAIT_MS,
  SOURCE_IMAP_PASSWORD,
  STALWART_IMAPS_PORT,
  TARGET_JMAP_PASSWORD,
  applyDeletion,
  driveUntil,
  getDeletions,
  runPassNow,
} from './apply-deletion-lib.ts';

const RUN = `scans-${Date.now()}-${process.pid}`;

/** What a person does in one of the two accounts, or sees there: one line (several-emails-under-one-id.mjs). */
const hand = (account: 'old' | 'new', ...what: ReadonlyArray<string | number>): string =>
  execFileSync('node', ['test/e2e/several-emails-under-one-id.mjs', ...what.map(String)], {
    encoding: 'utf8',
    env: {
      ...process.env,
      IMAP_HOST: '127.0.0.1',
      IMAP_PORT: STALWART_IMAPS_PORT,
      IMAP_TLS: 'true',
      IMAP_USER: account === 'old' ? 'source@dev.local' : 'target@dev.local',
      IMAP_PASSWORD: account === 'old' ? SOURCE_IMAP_PASSWORD : TARGET_JMAP_PASSWORD,
      MESSAGE_ID: `<${RUN}@scans.example>`,
    },
  }).trim();

/** The lines about these three on the page with what was deleted in the old account. */
const lines = async () =>
  (await getDeletions()).confirmed.flatMap((one) => {
    const scan = new RegExp(`^Scan (\\d) \\(${RUN}\\)$`).exec(one.displayName ?? '')?.[1];
    return scan === undefined ? [] : [{ scan: Number(scan), hash: one.naturalKeyHash, evidence: one.evidence }];
  });
const asked = async () =>
  (await lines())
    .map(({ scan, evidence }) => `${scan} ${evidence}`)
    .sort()
    .join(', ');

/** Passes until it says this, and what it said last where it never does. */
async function comesTo(expected: string, read: () => string | Promise<string>): Promise<void> {
  let said = '';
  await driveUntil(MAIN_MAPPING_ID, async () => ((said = await read()) === expected ? true : undefined), PASS_WAIT_MS).catch((err: unknown) => {
    expect(said, String(err)).toBe(expected);
    throw err;
  });
}
const WAIT = PASS_WAIT_MS + 60_000;

describe('three scans that a scanner gave one Message-ID', () => {
  it('each arrive, and a pass later there is still one copy of each', async () => {
    hand('old', 'put', 1, 2, 3);
    await comesTo('1 read, 2 read, 3 read; in the bin: none', () => hand('new', 'list'));
    await runPassNow(MAIN_MAPPING_ID);
    expect(hand('new', 'list')).toBe('1 read, 2 read, 3 read; in the bin: none');
  }, WAIT);

  it('are not read for each other: the one marked unread is the one that is unread in the new account', async () => {
    hand('old', 'unread', 2);
    await comesTo('1 read, 2 unread, 3 read; in the bin: none', () => hand('new', 'list'));
  }, WAIT);

  it('the one that is thrown away is asked about, and none that is still there; a press takes that one', async () => {
    hand('old', 'throw-away', 3);
    await comesTo('3 trashed', asked);
    expect(hand('new', 'list'), 'nothing is removed that nobody pressed').toBe('1 read, 2 unread, 3 read; in the bin: none');

    const { status, body } = await applyDeletion(MAIN_MAPPING_ID, (await lines())[0]!.hash);
    expect(status, JSON.stringify(body)).toBe(200);
    expect(hand('new', 'list')).toBe(`1 read, 2 unread; in the bin: ${body.kind === 'binned' ? '3 read' : 'none'}`);
  }, WAIT);

  it('a pass later the other two are where they were, and nothing is asked any more', async () => {
    const before = hand('new', 'list');
    await runPassNow(MAIN_MAPPING_ID);
    expect(await asked()).toBe('');
    expect(hand('new', 'list')).toBe(before);
  }, WAIT);
});
