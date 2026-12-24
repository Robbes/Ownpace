// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * `JmapContactTarget` against a REAL Stalwart (workplan 0031 T2.2).
 *
 * The unit tests run against a fake transport, so they pin the connector's
 * shape and prove nothing about the server. Everything this file asserts was
 * established by hand in `scripts/jmap-target-spike.ts` on 2026-08-05 — this is
 * that evidence turned into something that fails when it stops being true.
 *
 * NOTHING NEEDS CONFIGURING. `vitest.global-setup.ts` provisions a Stalwart
 * with Testcontainers and exports `STALWART_JMAP_URL`, `STALWART_JMAP_USERNAME`
 * and `STALWART_JMAP_PASSWORD` before any test file loads, so this runs — and
 * is gated in CI — under:
 *
 *     pnpm test:integration
 *
 * CORRECTED 2026-08-05, because the first version of this comment told the
 * owner to point it at their dev Stalwart with
 * `STALWART_JMAP_URL=http://127.0.0.1:18080`. That variable is OVERWRITTEN by
 * the global setup, so the run went to the Testcontainers instance instead and
 * the instruction was noise. Worse, this file then read a hardcoded
 * `target@dev.local` and a loopback password default while ignoring the two
 * variables the harness actually exports — it passed because the fixture
 * happens to use those exact values, which is luck rather than correctness.
 * Both are read properly now, the way `shadow-pass.integration.test.ts` reads
 * them.
 *
 * The skip below says WHAT WAS NOT VERIFIED rather than "skipped", because a
 * suite that goes green having checked nothing is the failure mode this repo
 * keeps finding. Under the integration project it is effectively unreachable —
 * the harness always sets the URL — so it guards the case of someone running
 * this file outside the harness, and nothing else. Worth saying, because a
 * guard that cannot fire where it matters is not the protection it looks like.
 */

import { createHash } from 'node:crypto';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { JmapContactTarget } from './jmap-contact-target.ts';
import { loadJmapSession } from './jmap-session.ts';
import { askJmap, destroyJmapFixtures } from './__testing__/jmap-fixture-cleanup.ts';
import type { RawContact, TargetEntry } from '@openmig/shared';
import { contactNaturalKeyHash } from '@openmig/shared';

const BASE = process.env.STALWART_JMAP_URL;
// The names the global setup exports, not names of this file's own invention.
const USER = process.env.STALWART_JMAP_USERNAME ?? 'target@dev.local';
/**
 * The dev fixture credential, applied only against loopback.
 *
 * `target_password` is not a secret: it is `setup-stalwart.sh`'s committed
 * fixture password, in the repo in plain text, for a throwaway container of
 * `dev.local` accounts. What hard rule 3 is about is a real credential
 * reaching a real server, so the default stops at the boundary where that
 * becomes possible — point this at a non-loopback host and it must be told.
 */
const LOOPBACK = /^https?:\/\/(127\.0\.0\.1|localhost|\[::1\])(:|\/|$)/.test(BASE ?? '');
const PASSWORD = process.env.STALWART_JMAP_PASSWORD ?? (LOOPBACK ? 'target_password' : undefined);

/** A card with the properties our own `Contact` model cannot carry. */
function fixtureVcard(uid: string): string {
  return [
    'BEGIN:VCARD',
    'VERSION:4.0',
    `UID:${uid}`,
    'FN:Integration Fixture',
    'N:Fixture;Integration;;;',
    'ORG:Ownpace;Engineering',
    'ROLE:Probe',
    'EMAIL;TYPE=work:fixture@dev.local',
    'TEL;TYPE=cell:+31600000001',
    'ADR;TYPE=work:;;Keizersgracht 1;Amsterdam;;1015 CJ;NL',
    'IMPP:xmpp:fixture@dev.local',
    'GEO:geo:52.3676,4.9041',
    'CATEGORIES:fixture',
    'X-OPENMIG-PROBE:this property has no JSContact equivalent',
    'END:VCARD',
    '',
  ].join('\r\n');
}

function raw(uid: string): RawContact {
  const vcard = fixtureVcard(uid);
  return { vcard, item: { uid, vcard } as unknown as RawContact['item'] };
}

if (!BASE || !PASSWORD) {
  console.warn(
    '[jmap-contacts] NOT RUN: no STALWART_JMAP_URL. Under `pnpm test:integration` the global ' +
      'setup provides one, so seeing this means the harness did not start Stalwart.',
  );
  describe.skip('JMAP contacts target — NOT VERIFIED against a real server', () => {
    it('was not run, so nothing below is known to hold', () => {
      expect(true).toBe(true);
    });
  });
} else {
  describe('JmapContactTarget against a real Stalwart', () => {
    // Unique per run, so a previous run's leftovers cannot make an assertion
    // pass for the wrong reason.
    const stamp = `${process.pid}-${Math.floor(Math.random() * 1e6)}`;
    const uid = `openmig-it-${stamp}`;
    const target = new JmapContactTarget({ baseUrl: BASE, username: USER, password: PASSWORD });
    let bookId: string;
    const written: string[] = [];

    beforeAll(async () => {
      bookId = await target.ensureContactFolder({ path: '/books/default', name: 'Contacts' });
      expect(bookId).toBeTruthy();
    }, 60_000);

    afterAll(async () => {
      // Leave the fixture account as we found it. A test that litters makes the
      // NEXT run's "already exists" look like a finding.
      // Straight on the server, not through `removeItem`: since workplan 0149 T3 a
      // removal needs the version the item was written with, and a cleanup
      // has none. See `__testing__/jmap-fixture-cleanup.ts`. An id already
      // gone is answered inside the server's 200, so a throw here means the
      // cleanup did not happen, and fails the hook.
      await destroyJmapFixtures({
        baseUrl: BASE!,
        username: USER,
        password: PASSWORD!,
        type: 'ContactCard',
        ids: written,
      });
    }, 60_000);

    it('writes a contact and keys it by the vCard UID', async () => {
      const result = await target.upsertContact(bookId, raw(uid));
      expect(result.created).toBe(true);
      written.push(result.targetId);

      // The natural key is the whole point: it is what makes a mapping
      // switchable between this target and the CardDAV one without re-copying
      // (hard rule 1). Asserted through the SAME hash the ledger uses.
      const entries: TargetEntry[] = [];
      for await (const entry of target.listEntries()) entries.push(entry);
      const mine = entries.find((e) => e.targetId === result.targetId);
      expect(mine, `nothing in listEntries matched the id just written`).toBeDefined();
      // Keyed by the SOURCE vCard's UID, not by anything the server invented.
      // Looked up by targetId first so this compares the key rather than
      // finding by the key and then asserting it — which would hold whatever
      // the connector did.
      expect(mine!.naturalKey).toBe(uid);
      expect(contactNaturalKeyHash(mine!.naturalKey)).toBe(contactNaturalKeyHash(uid));
    }, 60_000);

    it('adopts on a second pass instead of writing a duplicate', async () => {
      const again = await target.upsertContact(bookId, raw(uid));
      // A duplicate is a SUCCESSFUL write nobody notices until an address book
      // is twice its size, which is why this is the assertion that matters
      // most in the file.
      expect(again.created).toBe(false);
      expect(again.adopted).toBe(true);
      expect(again.targetId).toBe(written[0]);
    }, 60_000);

    it('stores the properties our own normalised model could not carry', async () => {
      // ROLE, IMPP, GEO and an X- property with no JSContact equivalent at all.
      // Route (2) — letting the SERVER convert — exists precisely so these
      // survive; converting from `Contact` would have dropped every one of
      // them silently.
      const entries: TargetEntry[] = [];
      for await (const entry of target.listEntries(bookId)) entries.push(entry);
      expect(entries.some((e) => e.naturalKey === uid)).toBe(true);

      // Read the raw card to see what actually landed. Deliberately NOT
      // through the connector — the point is what the SERVER holds, and a
      // helper that shares the connector's assumptions could agree with it
      // while both were wrong.
      const auth = `Basic ${Buffer.from(`${USER}:${PASSWORD}`).toString('base64')}`;
      const session = (await fetch(`${BASE}/.well-known/jmap`, {
        headers: { Authorization: auth },
      }).then((r) => r.json())) as { primaryAccounts?: Record<string, string> };
      const accountId = session.primaryAccounts?.['urn:ietf:params:jmap:contacts'];
      expect(accountId, 'the session advertises no contacts account').toBeTruthy();

      const response = (await fetch(`${BASE}/jmap`, {
        method: 'POST',
        headers: { Authorization: auth, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          using: ['urn:ietf:params:jmap:core', 'urn:ietf:params:jmap:contacts'],
          methodCalls: [
            [
              'ContactCard/get',
              // `vCard` NAMED, because ContactCard/get does not volunteer it.
              // A read that omits it returns a card that looks complete, and
              // this assertion would then fail for a reason that has nothing
              // to do with what the server stored.
              { accountId, ids: null, properties: ['uid', 'vCard', 'onlineServices', 'titles'] },
              '0',
            ],
          ],
        }),
      }).then((r) => r.json())) as {
        methodResponses?: Array<[string, { list?: Array<Record<string, unknown>> }, string]>;
      };

      // ISOLATE OUR CARD first. Grepping the whole response body would pass on
      // somebody else's: `packages/core/src/jmap-contact-sync.integration.test.ts`
      // plants an identical `X-OPENMIG-PROBE` against the same Stalwart
      // account, so a body-wide `toContain` would go green even if this test
      // had written nothing. It only fails when BOTH suites are broken at once,
      // which is the vacuous shape this repo keeps finding.
      const list = response.methodResponses?.[0]?.[1]?.list ?? [];
      const card = list.find((c) => c.uid === uid);
      expect(card, `no card on the server with uid ${uid}`).toBeDefined();
      // The RFC 9555 escape hatch, carrying the property JSContact has no home
      // for. If this ever stops holding, a JMAP contacts migration silently
      // starts thinning every card that has an X- property — which is most of
      // the ones a real address book contains.
      expect(JSON.stringify(card!.vCard ?? {}).toLowerCase()).toContain('x-openmig-probe');
      // And the properties our own `Contact` model has no field for at all.
      expect(card!.onlineServices, 'IMPP did not survive').toBeDefined();
      expect(JSON.stringify(card!.titles ?? {})).toContain('Probe');
    }, 60_000);

    it('refuses to rewrite a card whose stored shape has moved under us', async () => {
      const result = await target.upsertContact(bookId, raw(uid), {
        overwrite: true,
        expectedTargetVersion: 'a fingerprint this card has never had',
      });
      // Hard rule 2, on a transport with no ETag: the guard is a fingerprint of
      // the card as stored. An owner who edited our copy in the new system —
      // which shadow migration positively invites — keeps their edit.
      expect(result.conflicted).toBe(true);
    }, 60_000);

    it('rewrites when the version we hold still matches', async () => {
      const first = await target.upsertContact(bookId, raw(uid), { overwrite: true });
      expect(first.updated).toBe(true);
      expect(first.targetVersion).toBeDefined();

      const second = await target.upsertContact(bookId, raw(uid), {
        overwrite: true,
        expectedTargetVersion: first.targetVersion,
      });
      // Same bytes in, so the stored card is unchanged and the fingerprint must
      // be stable. An unstable one would report a conflict on every pass and
      // silently stop update propagation working at all — which is why this
      // asserts the round trip rather than just the first write.
      expect(second.conflicted).toBeUndefined();
      expect(second.updated).toBe(true);
    }, 60_000);

    it('removes a card and reports it as deleted rather than binned', async () => {
      const doomed = `${uid}-doomed`;
      const created = await target.upsertContact(bookId, raw(doomed));
      // With the version it was written with: without one nothing is removed
      // (workplan 0149 T3).
      const removal = await target.removeItem(created.targetId, {
        ...(created.targetVersion !== undefined ? { expectedTargetVersion: created.targetVersion } : {}),
      });
      // JMAP contacts has no trash collection to move a card into, unlike the
      // mail writer's trash mailbox. Understating recoverability is the safe
      // direction to be wrong in.
      expect(removal.kind).toBe('deleted');

      const entries: TargetEntry[] = [];
      for await (const entry of target.listEntries()) entries.push(entry);
      expect(entries.some((e) => e.naturalKey === doomed)).toBe(false);
    }, 60_000);
  });

  /**
   * WHAT CHANGED, AND WHAT THE SERVER WILL NOT TAKE (2026-12-24).
   *
   * The cases above rewrite a card with the bytes it already has, and hold a
   * made-up version against it. So they passed while an edit made on the server
   * left our version of the card as it was, while what was taken off a card on
   * the old side stayed on it here, and while an address book larger than one of
   * the server's answers was read as if it ended there. What the server holds is
   * asked of the server itself (`askJmap`), not of the writer.
   */
  describe('a card that changed, and one the server refuses, against a real Stalwart', () => {
    const stamp = `${process.pid}-${Math.floor(Math.random() * 1e6)}`;
    const server = { baseUrl: BASE, username: USER, password: PASSWORD, type: 'ContactCard' } as const;
    const written: string[] = [];
    let bookId = '';

    /** A writer of its own for each step, as each pass has. */
    const writer = () => new JmapContactTarget({ baseUrl: BASE, username: USER, password: PASSWORD });

    const card = (uid: string, ...lines: string[]): RawContact => {
      const vcard = ['BEGIN:VCARD', 'VERSION:4.0', `UID:${uid}`, ...lines, 'END:VCARD', ''].join('\r\n');
      return { vcard, item: { uid, vcard } as unknown as RawContact['item'] };
    };
    const PHONE = '+31600000001';
    const copied = async (uid: string, ...lines: string[]) => {
      const result = await writer().upsertContact(bookId, card(uid, 'FN:Noor Voorbeeld', `TEL;TYPE=cell:${PHONE}`, ...lines));
      expect(result.created).toBe(true);
      written.push(result.targetId);
      return { id: result.targetId, version: result.targetVersion };
    };
    const changed = (uid: string, version: string | undefined, ...lines: string[]) =>
      writer().upsertContact(bookId, card(uid, 'FN:Noor de Voorbeeld', ...lines), {
        overwrite: true,
        ...(version !== undefined ? { expectedTargetVersion: version } : {}),
      });

    /** The cards the server holds under one UID, each as one text. `vCard` is asked for by name: it is not volunteered. */
    const onTheServer = async (uid: string): Promise<string[]> => {
      const properties = ['uid', 'name', 'phones', 'emails', 'notes', 'anniversaries', 'media', 'vCard'];
      const { ids } = await askJmap<{ ids: string[] }>(server, 'ContactCard/query', { filter: { uid } });
      const { list } = await askJmap<{ list: Array<Record<string, unknown>> }>(server, 'ContactCard/get', { ids, properties });
      return list.filter((held) => held.uid === uid).map((held) => JSON.stringify(held));
    };
    /** Somebody corrects the name on a card, in an app of their own. */
    const somebodyRenames = async (id: string, full: string): Promise<void> => {
      const { notUpdated } = await askJmap<{ notUpdated?: object | null }>(server, 'ContactCard/set', {
        update: { [id]: { name: { full } } },
      });
      expect(notUpdated ?? {}, 'the server did not take the edit this case is about').toEqual({});
    };
    /** The version a pass recorded until 2026-12-24: of the ids, the address books and the leftovers alone. */
    const versionUntilThen = async (id: string): Promise<string> => {
      const { list } = await askJmap<{ list: Array<Record<string, unknown>> }>(server, 'ContactCard/get', {
        ids: [id],
        properties: ['id', 'uid', 'addressBookIds', 'vCard'],
      });
      const { id: _id, ...rest } = list[0]!;
      const sorted = (value: unknown): unknown =>
        Array.isArray(value)
          ? value.map(sorted)
          : value !== null && typeof value === 'object'
            ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => [k, sorted(v)]))
            : value;
      return createHash('sha256').update(JSON.stringify(sorted(rest))).digest('hex');
    };

    beforeAll(async () => {
      bookId = await writer().ensureContactFolder({ path: '/books/default', name: 'Contacts' });
    }, 60_000);

    afterAll(() => destroyJmapFixtures({ ...server, ids: written }), 120_000);

    it('rewrites a changed card in place: what came on it is there, and what was taken off it is not', async () => {
      const uid = `openmig-changed-${stamp}`;
      const first = await copied(uid, 'NOTE:belt liever na zessen', 'X-OPENMIG-PROBE:only here');

      const second = await changed(uid, first.version, 'EMAIL:noor@example.org', 'BDAY:19800102');

      expect(second).toMatchObject({ targetId: first.id, updated: true });
      const held = await onTheServer(uid);
      expect(held).toHaveLength(1);
      for (const there of ['Noor de Voorbeeld', 'noor@example.org', '1980']) expect(held[0]).toContain(there);
      for (const gone of [PHONE, 'belt liever', 'only here']) expect(held[0]).not.toContain(gone);
      // The version it leaves is the card's own, so the next change comes through too.
      expect(await changed(uid, second.targetVersion, `TEL:${PHONE}`)).toMatchObject({ targetId: first.id, updated: true });
      expect((await onTheServer(uid))[0]).toContain(PHONE);
    }, 60_000);

    it('reads a card with a photo the same twice, so a change of it is not taken for an edit', async () => {
      const uid = `openmig-photo-${stamp}`;
      const PHOTO =
        'PHOTO:data:image/png;base64,' +
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
      const first = await copied(uid, PHOTO);
      expect((await onTheServer(uid))[0]).toContain('"media"');

      expect(await changed(uid, first.version, PHOTO)).toMatchObject({ targetId: first.id, updated: true });
    }, 60_000);

    it('keeps an edit somebody makes on the server, against a change and against a removal', async () => {
      const uid = `openmig-edited-${stamp}`;
      const first = await copied(uid);
      const before = await versionUntilThen(first.id);
      await somebodyRenames(first.id, 'Noor van Dijk');
      // Why the version is of the whole card: what it was made of until then says nothing of this edit.
      expect(await versionUntilThen(first.id)).toBe(before);

      expect(await changed(uid, first.version)).toMatchObject({ targetId: first.id, conflicted: true });
      expect(await writer().removeItem(first.id, { expectedTargetVersion: first.version! })).toEqual({ conflicted: true });

      const held = await onTheServer(uid);
      expect(held).toHaveLength(1);
      expect(held[0]).toContain('Noor van Dijk');
      expect(held[0]).not.toContain('Noor de Voorbeeld');
    }, 60_000);

    it('takes a version recorded until 2026-12-24 for a change, and not for a removal', async () => {
      const uid = `openmig-older-${stamp}`;
      const first = await copied(uid);
      const recorded = await versionUntilThen(first.id);

      expect(await writer().removeItem(first.id, { expectedTargetVersion: recorded })).toEqual({ unversioned: true });
      const second = await changed(uid, recorded, `TEL:${PHONE}`);

      expect(second).toMatchObject({ targetId: first.id, updated: true });
      expect(second.targetVersion).not.toBe(recorded);
      expect(await writer().removeItem(first.id, { expectedTargetVersion: second.targetVersion! })).toEqual({ kind: 'deleted' });
      expect(await onTheServer(uid)).toEqual([]);
    }, 60_000);

    it('says a card somebody deleted there is gone, and makes it not again', async () => {
      const uid = `openmig-gone-${stamp}`;
      const first = await copied(uid);
      await destroyJmapFixtures({ ...server, ids: [first.id] });

      expect(await changed(uid, first.version)).toMatchObject({ created: false, goneFromTarget: true });
      const remove = (goneCounts: boolean) => writer().removeItem(first.id, { expectedTargetVersion: first.version!, goneCounts });
      // Not found is what a wrong id gets as well, so it counts only for a removal that was sent before.
      await expect(remove(false)).rejects.toThrow(/could not destroy .*notFound/);
      expect(await remove(true)).toEqual({ kind: 'deleted' });
      expect(await onTheServer(uid)).toEqual([]);
    }, 60_000);

    it('writes no second card when somebody else wrote it since this writer looked', async () => {
      const uid = `openmig-raced-${stamp}`;
      const early = writer();
      // Its first card makes it look at what is there: this one is not yet.
      const other = await early.upsertContact(bookId, card(`openmig-raced-other-${stamp}`, 'FN:Iemand Anders'));
      written.push(other.targetId);
      const first = await copied(uid);

      const again = await early.upsertContact(bookId, card(uid, 'FN:Noor Voorbeeld'));

      expect(again).toMatchObject({ targetId: first.id, created: false, adopted: true });
      expect(await onTheServer(uid)).toHaveLength(1);
    }, 60_000);

    it('says what the server refused, in the words it gave, and writes nothing', async () => {
      const broken = `openmig-broken-${stamp}`;
      const noCard = { ...card(broken), vcard: `UID:${broken}\r\nthis is not a card\r\n` };
      await expect(writer().upsertContact(bookId, noCard)).rejects.toThrow(
        new RegExp(`ContactCard/parse produced no card for ${broken}: .+ Nothing was written`),
      );

      const homeless = `openmig-homeless-${stamp}`;
      await expect(writer().upsertContact('zzzzzz', card(homeless, 'FN:Noor Voorbeeld'))).rejects.toThrow(
        new RegExp(`ContactCard/set refused ${homeless}: invalidProperties \\(properties: addressBookIds`),
      );
      expect(await onTheServer(broken)).toEqual([]);
      expect(await onTheServer(homeless)).toEqual([]);
    }, 60_000);

    it('finds a card past the most the server gives in one answer, changes it, and lists them all', async () => {
      const authorization = `Basic ${Buffer.from(`${USER}:${PASSWORD}`).toString('base64')}`;
      const session = await loadJmapSession(`${BASE}/.well-known/jmap`, authorization);
      const limits = session.capabilities?.['urn:ietf:params:jmap:core'] as { maxObjectsInGet: number; maxObjectsInSet: number };
      const uids = Array.from({ length: limits.maxObjectsInGet + 20 }, (_, i) => `openmig-many-${stamp}-${i}`);
      const step = Math.min(limits.maxObjectsInSet, 200);
      for (let at = 0; at < uids.length; at += step) {
        const create = Object.fromEntries(
          uids.slice(at, at + step).map((uid, i) => [
            `k${i}`,
            { '@type': 'Card', version: '1.0', uid, name: { full: `Contact ${uid}` }, addressBookIds: { [bookId]: true } },
          ]),
        );
        const { created, notCreated } = await askJmap<{ created?: Record<string, { id: string }>; notCreated?: object | null }>(
          server,
          'ContactCard/set',
          { create },
        );
        expect(notCreated ?? {}).toEqual({});
        written.push(...Object.values(created ?? {}).map((made) => made.id));
      }
      // What the writer asked before: every card at once. The server stops at its limit, and says nothing of the rest.
      const { list } = await askJmap<{ list: unknown[] }>(server, 'ContactCard/get', { ids: null, properties: ['uid'] });
      expect(list).toHaveLength(limits.maxObjectsInGet);

      const listed = new Set<string>();
      for await (const entry of writer().listEntries()) listed.add(entry.naturalKey);
      expect(uids.filter((uid) => !listed.has(uid))).toEqual([]);

      // One the first answer does not have: known, so neither written twice nor taken for deleted.
      const first = new Set((list as Array<{ uid: string }>).map((held) => held.uid));
      const past = uids.find((uid) => !first.has(uid))!;
      expect(await writer().upsertContact(bookId, card(past, 'FN:Noor Voorbeeld'))).toMatchObject({ created: false, adopted: true });
      expect(await changed(past, undefined)).toMatchObject({ updated: true });
      expect(await onTheServer(past)).toEqual([expect.stringContaining('Noor de Voorbeeld')]);
    }, 180_000);
  });
}
