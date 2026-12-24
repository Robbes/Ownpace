// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A CONTACT SOMEBODY CHANGED, ON EITHER SIDE, OVER JMAP (workplan 0031 T2,
 * found when its real-server test got a changed card; 2026-12-24).
 *
 * JMAP gives a contact no ETag, so the writer keeps a fingerprint of the card
 * as the server stores it, and compares it before it rewrites or removes a
 * copy. Two things were wrong with what it read and wrote:
 *
 *  1. The fingerprint was of four properties: the ids, the address books and
 *     the vCard leftovers. A name, a phone number or an address is in none of
 *     them, so somebody's own edit on the new system was not seen: the next
 *     change on the old side wrote over it, and a removal took the edited card.
 *  2. A JMAP update is a patch (RFC 8620 §5.3): what it does not name stays. So
 *     a note, or the last phone number, taken off a card on the old side stayed
 *     on the new one, and the pass counted the card as brought up to date.
 *
 * The fake below keeps to the two rules both came from: `ContactCard/get`
 * returns the properties it is asked for and no others, and
 * `ContactCard/set` patches. `jmap-contact-target.unit.test.ts` holds the rest
 * of the writer, and `jmap-contact-target.integration.test.ts` tries both
 * against a real Stalwart.
 */

import { createHash } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RawContact } from '@openmig/shared';
import { JmapContactTarget } from './jmap-contact-target.ts';

type Card = Record<string, unknown>;

const BOOK = 'book-1';
const UID = 'noor-1';

/** What the fake server holds, by id. */
let stored: Map<string, Card>;

/** The vCard lines these tests use, as a server reads them. */
function parsed(vcard: string): Card {
  const value = (name: string) => new RegExp(`^${name}:(.*)$`, 'm').exec(vcard)?.[1]?.trim();
  const card: Card = { '@type': 'Card', uid: value('UID'), name: { full: value('FN') } };
  const phone = value('TEL');
  if (phone) card.phones = { k1: { number: phone } };
  const note = value('NOTE');
  if (note) card.notes = { k1: { note } };
  const own = value('X-OPENMIG-PROBE');
  if (own) card.vCard = { properties: [['x-openmig-probe', {}, 'unknown', own]] };
  return card;
}

/** One method call, answered by the RFC's own rules. */
function answer(method: string, args: Record<string, unknown>): unknown {
  switch (method) {
    case 'ContactCard/get': {
      const ids = args.ids as string[] | null;
      const names = args.properties as string[] | undefined;
      const list = [...stored].filter(([id]) => ids === null || ids.includes(id)).map(([id, card]) => {
        // Unasked, a server leaves `vCard` out, as Stalwart does.
        const asked = Object.entries(card).filter(([name]) => (names ? names.includes(name) : name !== 'vCard'));
        return { id, ...Object.fromEntries(asked) };
      });
      return { list };
    }
    case 'ContactCard/parse':
      return { parsed: { blob: [parsed(uploaded)] } };
    case 'ContactCard/set': {
      const { create, update, destroy } = args as {
        create?: Record<string, Card>;
        update?: Record<string, Card>;
        destroy?: string[];
      };
      for (const card of Object.values(create ?? {})) stored.set('c1', card);
      for (const [id, patch] of Object.entries(update ?? {})) {
        const next = { ...stored.get(id), ...patch };
        // `null` takes a property off (RFC 8620 §5.3); one that is not named stays.
        stored.set(id, Object.fromEntries(Object.entries(next).filter(([, value]) => value !== null)));
      }
      for (const id of destroy ?? []) stored.delete(id);
      return {
        ...(create ? { created: { '0': { id: 'c1' } } } : {}),
        ...(update ? { updated: Object.fromEntries(Object.keys(update).map((id) => [id, null])) } : {}),
        ...(destroy ? { destroyed: destroy } : {}),
      };
    }
    default:
      throw new Error(`this fake has no answer to ${method}`);
  }
}

let uploaded = '';

beforeEach(() => {
  stored = new Map();
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    const json = (body: unknown) => new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' } });
    if (url.includes('/.well-known/jmap')) return json({ accounts: { a: { name: 'noor@example.test' } } });
    if (url.includes('/upload/')) {
      uploaded = String(init.body);
      return json({ blobId: 'blob' });
    }
    const [[method, args]] = (JSON.parse(String(init.body)) as { methodCalls: [[string, Record<string, unknown>]] }).methodCalls;
    return json({ methodResponses: [[method, answer(method, args), 'c1']] });
  });
});

afterEach(() => vi.unstubAllGlobals());

/** A writer of its own for each step, as each pass has. */
const target = () => new JmapContactTarget({ baseUrl: 'http://jmap.example.test', username: 'noor@example.test', password: 'pw' });

function contact(...lines: string[]): RawContact {
  const vcard = ['BEGIN:VCARD', 'VERSION:4.0', `UID:${UID}`, 'FN:Noor Voorbeeld', ...lines, 'END:VCARD', ''].join('\r\n');
  return { vcard, item: { uid: UID, vcard } as unknown as RawContact['item'] };
}

/** Copy the card, and hand back the version a pass records for it. */
async function copied(...lines: string[]): Promise<string> {
  const result = await target().upsertContact(BOOK, contact(...lines));
  expect(result).toMatchObject({ targetId: 'c1', created: true });
  return result.targetVersion!;
}

const changedOnTheOldSide = (version: string | undefined, ...lines: string[]) =>
  target().upsertContact(BOOK, contact(...lines), {
    overwrite: true,
    ...(version !== undefined ? { expectedTargetVersion: version } : {}),
  });

/** The fingerprint as it was made until alpha.44: of the four properties alone, `id` left out. */
function versionOfOld(card: Card): string {
  const sorted = (value: unknown): unknown =>
    value === null || typeof value !== 'object' || Array.isArray(value)
      ? value
      : Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => [k, sorted(v)]));
  const { uid, addressBookIds, vCard } = card;
  return createHash('sha256')
    .update(JSON.stringify(sorted({ uid, addressBookIds, ...(vCard !== undefined ? { vCard } : {}) })))
    .digest('hex');
}

/** What somebody can change on a card in their new address book, one property at a time (RFC 9553 §2). */
const EDITS: ReadonlyArray<readonly [string, unknown]> = [
  ['name', { full: 'Noor de Voorbeeld' }],
  ['nicknames', { k1: { name: 'Noortje' } }],
  ['organizations', { k1: { name: 'Ownpace' } }],
  ['titles', { k1: { name: 'Beheerder' } }],
  ['speakToAs', { grammaticalGender: 'feminine' }],
  ['emails', { k1: { address: 'noor@example.org' } }],
  ['phones', { k1: { number: '+31600000002' } }],
  ['onlineServices', { k1: { uri: 'xmpp:noor@example.org' } }],
  ['preferredLanguages', { nl: { pref: 1 } }],
  ['calendars', { k1: { uri: 'https://example.org/noor.ics' } }],
  ['schedulingAddresses', { k1: { uri: 'mailto:noor@example.org' } }],
  ['addresses', { k1: { full: 'Voorbeeldstraat 1' } }],
  ['cryptoKeys', { k1: { uri: 'https://example.org/key' } }],
  ['directories', { k1: { uri: 'https://example.org/dir' } }],
  ['links', { k1: { uri: 'https://example.org' } }],
  ['media', { k1: { kind: 'photo', uri: 'data:image/png;base64,AAAA' } }],
  ['localizations', { nl: { 'name/full': 'Noor' } }],
  ['anniversaries', { k1: { kind: 'birth', date: { year: 1980 } } }],
  ['keywords', { familie: true }],
  ['notes', { k1: { note: 'belt liever na zessen' } }],
  ['personalInfo', { k1: { kind: 'hobby', value: 'schaken' } }],
  ['relatedTo', { 'urn:uuid:1': { relation: { friend: true } } }],
  ['members', { 'urn:uuid:2': true }],
  ['kind', 'org'],
  ['language', 'nl'],
  ['addressBookIds', { 'book-2': true }],
  ['vCard', { properties: [['x-own', {}, 'unknown', 'mine']] }],
];

describe('an edit somebody makes on the new system', () => {
  it.each(EDITS)('%s: a change on the old side does not write over it', async (property, value) => {
    const version = await copied('TEL:+31600000001');
    stored.set('c1', { ...stored.get('c1'), [property]: value });

    const result = await changedOnTheOldSide(version, 'TEL:+31600000003');

    expect(result).toEqual({ targetId: 'c1', created: false, conflicted: true });
    expect(stored.get('c1')).toMatchObject({ [property]: value });
  });

  it('a removal leaves the card that was edited', async () => {
    const version = await copied('TEL:+31600000001');
    stored.set('c1', { ...stored.get('c1'), phones: { k1: { number: '+31600000002' } } });

    expect(await target().removeItem('c1', { expectedTargetVersion: version })).toEqual({ conflicted: true });
    expect(stored.has('c1')).toBe(true);
  });

  it('what a server notes about the card itself is no edit', async () => {
    const version = await copied('TEL:+31600000001');
    stored.set('c1', { ...stored.get('c1'), updated: '2026-12-24T10:00:00Z', prodId: '-//example//EN', version: '1.0' });

    expect(await changedOnTheOldSide(version, 'TEL:+31600000003')).toMatchObject({ updated: true });
  });
});

describe('a change on the old side', () => {
  it('arrives, and the version it leaves lets the next one through', async () => {
    const first = await changedOnTheOldSide(await copied('TEL:+31600000001'), 'TEL:+31600000003');
    expect(first).toMatchObject({ targetId: 'c1', updated: true });
    expect(stored.get('c1')).toMatchObject({ phones: { k1: { number: '+31600000003' } } });

    expect(await changedOnTheOldSide(first.targetVersion, 'TEL:+31600000004')).toMatchObject({ updated: true });
    expect(stored.get('c1')).toMatchObject({ phones: { k1: { number: '+31600000004' } } });
  });

  it('takes off the new side what it took off the old one', async () => {
    const version = await copied('TEL:+31600000001', 'NOTE:belt liever na zessen', 'X-OPENMIG-PROBE:own');
    expect(stored.get('c1')).toHaveProperty('notes');

    expect(await changedOnTheOldSide(version)).toMatchObject({ updated: true });

    expect(Object.keys(stored.get('c1')!).sort()).toEqual(['@type', 'addressBookIds', 'name', 'uid']);
  });
});

/**
 * A copy made before alpha.44 has a version of the four properties alone. It
 * still says that the card stands where it was put, and nothing about the rest.
 */
describe('a version recorded before alpha.44', () => {
  it('lets a change through as it did, takes nothing off, and gets a version of the whole card', async () => {
    await copied('TEL:+31600000001', 'NOTE:belt liever na zessen');
    const old = versionOfOld(stored.get('c1')!);

    const result = await changedOnTheOldSide(old, 'TEL:+31600000003');

    expect(result).toMatchObject({ updated: true });
    expect(stored.get('c1')).toMatchObject({ phones: { k1: { number: '+31600000003' } } });
    // Whether the note is ours or somebody's own cannot be told, so it stays.
    expect(stored.get('c1')).toHaveProperty('notes');
    // From here on an edit is seen.
    stored.set('c1', { ...stored.get('c1'), name: { full: 'Noor de Voorbeeld' } });
    expect(await changedOnTheOldSide(result.targetVersion)).toMatchObject({ conflicted: true });
  });

  it('still sees that the card was moved to another address book', async () => {
    await copied('TEL:+31600000001');
    const old = versionOfOld(stored.get('c1')!);
    stored.set('c1', { ...stored.get('c1'), addressBookIds: { 'book-2': true } });

    expect(await changedOnTheOldSide(old)).toMatchObject({ conflicted: true });
    expect(await target().removeItem('c1', { expectedTargetVersion: old })).toEqual({ conflicted: true });
  });

  it('removes nothing: it cannot say that nobody changed the card', async () => {
    await copied('TEL:+31600000001');
    const old = versionOfOld(stored.get('c1')!);

    expect(await target().removeItem('c1', { expectedTargetVersion: old })).toEqual({ unversioned: true });
    expect(stored.has('c1')).toBe(true);
  });
});
