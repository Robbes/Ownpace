// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * AN ACCOUNT THAT HOLDS MORE THAN A JMAP SERVER GIVES IN ONE ANSWER (workplan
 * 0031 T2 and T3; 2026-12-24).
 *
 * The contact and the file writer list the whole account before they write into
 * it, and again when a migration is checked. They asked for it in one call, and
 * a server answers one call with at most `maxObjectsInGet` objects (RFC 8620
 * §2, §5.1). Past that:
 *
 *  - Stalwart refuses the call. Every new and every changed item then failed,
 *    from the pass after the one that filled the account, and the check could
 *    not read it.
 *  - A server that gave the first ones and said nothing would have been worse: a
 *    contact past the end read as deleted on the new side, and a folder past it
 *    took no new file. None is known to; it costs nothing to ask on.
 *
 * The mail writer asked for the account's folders the same way: a folder past
 * the end was made again and refused, and a bin past it was not found, so that
 * a removal destroyed the message it should have put there.
 *
 * The fake below gives five at a time and does either. The real server is asked
 * in the three writers' own integration tests, with more than its limit in it.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RawContact, RawFileItem, TargetEntry } from '@openmig/shared';
import { JmapContactTarget } from './jmap-contact-target.ts';
import { JmapFileTarget } from './jmap-file-target.ts';
import { JmapTargetWriter } from './jmap-target.ts';

type Thing = Record<string, unknown> & { id: string };

const AT_ONCE = 5;

/** What the server holds, in the order it lists them. */
let held: Thing[];
/** What it does when more than it gives at once is asked for. */
let past: 'the first ones' | 'a refusal';
/** A server that miscounts: how many of its objects a `/query` leaves out, or the first page every time. */
let hidden: number;
let stuck: boolean;
/** Its first answer is a failure of its own, and every later one is well. */
let fails: boolean;
let calls: string[];

/** A patch as a server applies it (RFC 8620 §5.3): `mailboxIds/m12` names one key of a map, and null takes it off. */
function patched(thing: Thing, patch: Record<string, unknown>): Thing {
  const next: Thing = structuredClone(thing);
  for (const [path, value] of Object.entries(patch)) {
    const [property, key] = path.split('/') as [string, string?];
    if (key === undefined) next[property] = value;
    else if (value === null) delete (next[property] as Record<string, unknown>)[key];
    else (next[property] as Record<string, unknown>)[key] = value;
  }
  return next;
}

function answer(method: string, args: Record<string, unknown>): readonly [string, unknown] {
  calls.push(method);
  if (fails && calls.length === 1) return ['error', { type: 'serverFail' }];
  const [, verb] = method.split('/');
  switch (verb) {
    case 'get': {
      const ids = args.ids as string[] | null;
      const asked = ids === null ? held : held.filter((thing) => ids.includes(thing.id));
      if ((ids ?? held).length > AT_ONCE && (past === 'a refusal' || ids !== null)) {
        return ['error', { type: 'requestTooLarge' }];
      }
      return [method, { list: asked.slice(0, AT_ONCE) }];
    }
    case 'query': {
      const { position = 0, limit = 1000 } = args as { position?: number; limit?: number };
      const listed = held.slice(0, held.length - hidden);
      const from = stuck ? 0 : position;
      return [method, { ids: listed.slice(from, from + Math.min(limit, 4)).map((thing) => thing.id), total: held.length }];
    }
    case 'parse':
      return [method, { parsed: { blob: [{ uid: /UID:(.*)/.exec(uploaded)?.[1]?.trim(), name: { full: 'Changed' } }] } }];
    case 'set': {
      const { create, update } = args as { create?: Record<string, Thing>; update?: Record<string, Thing> };
      for (const [id, patch] of Object.entries(update ?? {})) {
        held = held.map((thing) => (thing.id === id ? patched(thing, patch) : thing));
      }
      const made = create?.['0'];
      if (made && held.some((thing) => thing.parentId === made.parentId && thing.name === made.name && made.name !== undefined)) {
        return [method, { notCreated: { '0': { type: 'alreadyExists' } } }];
      }
      const id = `n${held.length + 1}`;
      if (made) held = [...held, { ...made, id }];
      return [method, { ...(made ? { created: { '0': { id } } } : {}), ...(update ? { updated: {} } : {}) }];
    }
    default:
      throw new Error(`this fake has no answer to ${method}`);
  }
}

let uploaded = '';

beforeEach(() => {
  held = [];
  past = 'the first ones';
  hidden = 0;
  stuck = false;
  fails = false;
  calls = [];
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    const json = (body: unknown) => new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' } });
    if (url.includes('/.well-known/jmap')) {
      return json({
        accounts: { a: { name: 'noor@example.test' } },
        capabilities: { 'urn:ietf:params:jmap:core': { maxObjectsInGet: AT_ONCE } },
      });
    }
    if (url.includes('/upload/')) {
      uploaded = String(init.body);
      return json({ blobId: 'blob' });
    }
    const [[method, args]] = (JSON.parse(String(init.body)) as { methodCalls: [[string, Record<string, unknown>]] }).methodCalls;
    const [name, said] = answer(method, args);
    return json({ methodResponses: [[name, said, 'c1']] });
  });
});

afterEach(() => vi.unstubAllGlobals());

const CONFIG = { baseUrl: 'http://jmap.example.test', username: 'noor@example.test', password: 'pw' };
const contacts = () => new JmapContactTarget(CONFIG);
const files = () => new JmapFileTarget(CONFIG);
const mail = () => new JmapTargetWriter(CONFIG);

const cards = (count: number): Thing[] =>
  Array.from({ length: count }, (_, i) => ({ id: `c${i + 1}`, uid: `card-${i + 1}`, addressBookIds: { b: true } }));

function contact(uid: string): RawContact {
  const vcard = ['BEGIN:VCARD', 'VERSION:4.0', `UID:${uid}`, 'FN:Changed', 'END:VCARD', ''].join('\r\n');
  return { vcard, item: { uid, vcard } as unknown as RawContact['item'] };
}

/** Twelve folders, and a file in the last. */
const drive = (): Thing[] => [
  ...Array.from({ length: 12 }, (_, i) => ({ id: `d${i + 1}`, name: `map ${i + 1}`, parentId: null, nodeType: 'directory' })),
  { id: 'f1', name: 'brief.txt', parentId: 'd12', nodeType: 'file', size: 5 },
];

const file = (path: string): RawFileItem => ({
  item: { path, isDirectory: false, size: 5, modifiedAt: '2026-12-24T10:00:00Z', sourceRef: path },
  content: new TextEncoder().encode('hallo'),
});

const keysOf = async (entries: AsyncIterable<TargetEntry>): Promise<string[]> => {
  const keys: string[] = [];
  for await (const entry of entries) keys.push(entry.naturalKey);
  return keys;
};

describe.each(['the first ones', 'a refusal'] as const)('a server that answers more than it gives at once with %s', (answered) => {
  beforeEach(() => {
    past = answered;
  });

  it('contacts: every card is listed, and the ones past the end are known', async () => {
    held = cards(12);

    expect(await keysOf(contacts().listEntries())).toEqual(held.map((card) => card.uid));
    expect(await contacts().upsertContact('b', contact('card-11'))).toMatchObject({ targetId: 'c11', adopted: true });
    const changed = await contacts().upsertContact('b', contact('card-11'), { overwrite: true });
    expect(changed).toMatchObject({ targetId: 'c11', updated: true });
    expect(held.find((card) => card.id === 'c11')).toMatchObject({ name: { full: 'Changed' } });
  });

  it('files: every file is listed, and a folder past the end takes a new one', async () => {
    held = drive();

    expect(await keysOf(files().listEntries())).toEqual(['map 12/brief.txt']);
    expect(await files().upsertFile('', file('map 12/brief.txt'))).toMatchObject({ targetId: 'f1', adopted: true });
    expect(await files().upsertFile('', file('map 11/nieuw.txt'))).toMatchObject({ created: true });
    expect(held.at(-1)).toMatchObject({ name: 'nieuw.txt', parentId: 'd11' });
  });

  it('mail: a folder past the end is found, not made again, and so is the bin', async () => {
    const message = { id: 'e1', name: 'no folder', mailboxIds: { m1: true } };
    held = [message, ...Array.from({ length: 12 }, (_, i) => ({ id: `m${i + 1}`, name: `map ${i + 1}`, parentId: null }))];
    held[12] = { ...held[12]!, role: 'trash' };

    expect(await mail().ensureMailbox({ path: 'map 11', name: 'map 11', specialUse: 'normal' })).toBe('m11');
    expect(calls).not.toContain('Mailbox/set');

    expect(await mail().removeItem('e1')).toMatchObject({ kind: 'binned' });
    expect(held.find((thing) => thing.id === 'e1')).toMatchObject({ mailboxIds: { m12: true } });
  });
});

it('an account under the limit costs the one call it always did', async () => {
  held = cards(AT_ONCE - 1);
  expect(await keysOf(contacts().listEntries())).toHaveLength(AT_ONCE - 1);
  expect(calls).toEqual(['ContactCard/get']);
});

it('a list shorter than the server says it is, is never taken for all there is', async () => {
  held = cards(12);
  hidden = 2;
  await expect(keysOf(contacts().listEntries())).rejects.toThrow(/listed 10 of the 12/);

  hidden = 0;
  stuck = true;
  await expect(keysOf(contacts().listEntries())).rejects.toThrow(/listed 4 of the 12/);
});

it('a refusal of another kind is a failure, not a reason to ask page by page', async () => {
  held = cards(12);
  fails = true;
  await expect(keysOf(contacts().listEntries())).rejects.toThrow(/serverFail/);
  expect(calls).toEqual(['ContactCard/get']);
});
