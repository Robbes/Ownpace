// Copyright 2026 The Ownpace authors (Apache-2.0)
//
// A FILE WHOSE NAME ANOTHER FILE HAS IN THE NEW ACCOUNT (workplan 0058 T23; the
// owner, 2027-01-01), in a real appliance and at a real Nextcloud.
//
// Somebody has a file in the old account, and another one of the same name in
// the new one. Theirs is left alone, so ours is not copied, and the confirmed
// list said *Yours already* of it. Whoever then emptied the old account had
// lost it. Walked here as its owner walks it:
//
//   1. the new account has a file of that name first, the old account gets one
//      with other words, and a pass runs: theirs is as it was, and the
//      confirmed list says `name-taken` of it;
//   2. its owner gives the one in the new account another name, and the next
//      pass copies ours under the name that is free. Theirs is still there.
//
// It adds one file to both accounts and nothing else, and ends with both copied,
// so what runs after it finds an account with nothing left to do.
//
// PREREQUISITES: same running stack as selfhost-restart-resume.e2e.test.ts,
// which MUST have run to completion first.

import { describe, it, expect } from 'vitest';
import {
  BASE_URL,
  DAV_TARGET_USER,
  MAIN_MAPPING_ID,
  NEXTCLOUD_URL,
  PASS_WAIT_MS,
  TARGET_DAV_PASSWORD,
  davAuthHeader,
  driveUntil,
  nextcloudFetch,
} from './apply-deletion-lib.ts';

const SOURCE_USER = process.env.SEED_DAV_SOURCE_USER || 'e2e-source';
const SOURCE_PASSWORD = process.env.SEED_DAV_SOURCE_PASSWORD || '';
const NAME = 'a-name-that-is-taken.txt';
const THEIRS = 'what its owner wrote in the new account\n';
const OURS = 'what stands in the old account, and is longer than the other one\n';

const at = (user: string, name: string) => `${NEXTCLOUD_URL}/remote.php/dav/files/${user}/${encodeURIComponent(name)}`;
const inNew = davAuthHeader(DAV_TARGET_USER, TARGET_DAV_PASSWORD);

async function put(user: string, password: string, text: string): Promise<void> {
  const answer = await nextcloudFetch(at(user, NAME), { method: 'PUT', headers: { ...davAuthHeader(user, password), 'Content-Type': 'text/plain' }, body: text });
  expect([201, 204], `PUT ${NAME} as ${user}: ${answer.status}`).toContain(answer.status);
}
/** What the new account has under this name, or its refusal. */
async function read(name: string): Promise<string | number> {
  const answer = await nextcloudFetch(at(DAV_TARGET_USER, name), { headers: inNew });
  return answer.ok ? answer.text() : answer.status;
}
/** What the confirmed list says of the file, once it says anything. */
async function onTheList(): Promise<string | undefined> {
  const answer = await fetch(`${BASE_URL}/confirmed-list`);
  const raw = await answer.text();
  expect(answer.ok, `GET /confirmed-list: ${answer.status}\n${raw}`).toBe(true);
  const lists = Object.values(JSON.parse(raw) as Record<string, { rows: Array<{ naturalKey: string; state: string }> }>);
  return lists.flatMap(({ rows }) => rows).find(({ naturalKey }) => naturalKey === NAME)?.state;
}

describe('a file whose name another file has in the new account', () => {
  it('is left out, and the confirmed list says that its name is taken', async () => {
    await put(DAV_TARGET_USER, TARGET_DAV_PASSWORD, THEIRS);
    await put(SOURCE_USER, SOURCE_PASSWORD, OURS);
    const said = await driveUntil(MAIN_MAPPING_ID, onTheList, PASS_WAIT_MS);
    expect(said).toBe('name-taken');
    expect(await read(NAME), 'the file of its owner was changed').toBe(THEIRS);
  }, PASS_WAIT_MS + 60_000);

  it('comes after all once its owner gives the other one another name', async () => {
    const other = `the first ${NAME}`;
    const moved = await nextcloudFetch(at(DAV_TARGET_USER, NAME), { method: 'MOVE', headers: { ...inNew, Destination: at(DAV_TARGET_USER, other), Overwrite: 'F' } });
    expect(moved.status).toBe(201);
    await driveUntil(MAIN_MAPPING_ID, async () => ((await read(NAME)) === OURS ? true : undefined), PASS_WAIT_MS);
    expect(await read(other)).toBe(THEIRS);
    expect(await onTheList()).not.toBe('name-taken');
  }, PASS_WAIT_MS + 60_000);
});
