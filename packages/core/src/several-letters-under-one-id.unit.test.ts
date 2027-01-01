// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * SEVERAL LETTERS UNDER ONE MESSAGE-ID, AND WHAT HAPPENS TO THEM AFTERWARDS (0092 T17; 2027-01-01).
 *
 * `two-letters-under-one-id.unit.test.ts` holds that each of them arrives. Somebody files them, throws some away, and reads
 * others. Their server numbers a folder again, or a read fails. All of the following was wrong in the first build, and was
 * found by a second reading. The worst of it: a scan that was still there was offered for removal.
 *
 * And a good half is about ordinary mail, which has to go the way that it always went.
 */
import { createHash } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { askedByAnEarlierReleaseKey, contentHash, naturalKeyHash, type MailItem } from '@openmig/shared';
import { applyDeletion } from './apply-deletion.ts';
import { isOneOfSeveral } from './letters-under-one-id.ts';
import { runShadowPass } from './reconcile.ts';
import { atNine, bytes, Graph, Imap, journey, later, MAPPING, SCAN, TENANT } from './__testing__/mailboxes-with-letters.ts';

const mailboxes: ReadonlyArray<readonly [string, () => Imap | Graph]> = [
  ['over IMAP', () => new Imap()],
  ['over Graph', () => new Graph()],
];

beforeEach(atNine);
afterEach(() => vi.useRealTimers());

describe('a mark at IMAP once one of two is thrown away', () => {
  it('goes to the copy of the letter that was read', async () => {
    const source = new Imap();
    const one = source.put('INBOX', SCAN, 'one');
    const two = source.put('INBOX', SCAN, 'two');
    const { target, pass } = journey(source);
    await pass();
    expect(target.holds()).toEqual(['one', 'two']);
    source.drop(one);
    source.mark(two, ['$seen']);
    await pass();
    await pass();
    expect({ one: target.marksOf('one'), two: target.marksOf('two') }).toEqual({ one: [[]], two: [['$seen']] });
  });
});

describe('ordinary mail that was moved, and one read that failed', () => {
  it.each(['once', 'for a whole pass'])('is not copied a second time (the read fails %s)', async (how) => {
    const source = new Imap();
    source.folder('Archive');
    const mail = source.put('INBOX', '<ordinary@example>', 'a letter');
    const { target, pass } = journey(source);
    await pass();
    await pass();
    const there = source.move(mail, 'Archive');
    let failing = true;
    source.refuses = (handle, times) => handle === there && (how === 'once' ? times === 1 : failing);
    await pass();
    failing = false;
    for (let n = 0; n < 3; n += 1) await pass();
    expect(target.written).toEqual(['INBOX a letter']);
  });
});

describe('a folder that the server numbers again, from one', () => {
  it('brings the scans that come after it', async () => {
    const source = new Imap();
    const old = ['1', '2', '3', '4'].map((page) => source.put('INBOX', SCAN, page));
    const { target, pass } = journey(source);
    await pass();
    source.drop(old[2]!);
    source.drop(old[3]!);
    await pass();
    source.numberAgain('INBOX');
    await pass();
    source.put('INBOX', SCAN, 'new after that');
    await pass();
    await pass();
    expect(target.holds()).toContain('new after that');
  });
});

describe('a scan whose copy was removed, and that was put back beside another', () => {
  it.each(['INBOX', 'Scans'])('is not read again on every pass for ever, also where that is in another folder (%s)', async (where) => {
    const source = new Imap();
    source.folder('Trash');
    source.folder('Scans');
    const one = source.put('INBOX', SCAN, 'one');
    const two = source.put('INBOX', SCAN, 'two');
    const { target, ledger, pass, open } = journey(source);
    await pass();
    const inBin = [source.move(one, 'Trash'), source.move(two, 'Trash')];
    await pass();
    const asked = await open();
    expect(asked).toHaveLength(2);
    const first = (await ledger.find(TENANT, MAPPING, 'email', naturalKeyHash(SCAN)))!;
    expect(await ledger.applyDeletion(TENANT, MAPPING, 'email', first.naturalKeyHash)).toBe(true);
    target.loses(first.targetId);
    for (const handle of inBin) source.move(handle, where);
    await pass();
    await pass();
    source.fetched = [];
    for (let n = 0; n < 5; n += 1) await pass();
    expect(source.fetched).toEqual([]);
    expect(target.holds(), 'and the one that its owner had removed stays away').toEqual(['two']);
  });
});

describe('an account with no role for its folder of drafts', () => {
  it('gets one copy of a letter that is being written over a day, as before', async () => {
    const source = new Imap();
    source.folder('Drafts', 'normal');
    let draft = source.put('Drafts', '<written@example>', 'Dear');
    const { target, pass } = journey(source);
    await pass();
    for (const text of ['Dear Noor', 'Dear Noor, I', 'Dear Noor, I hope']) {
      source.drop(draft);
      draft = source.put('Drafts', '<written@example>', text);
      await pass();
    }
    expect(target.written).toEqual(['Drafts Dear']);
  });
});

describe('an ordinary letter with a line feed on its own, copied by the release before T11', () => {
  it('is told as moved, and not copied once more', async () => {
    const source = new Imap();
    source.folder('Archive');
    const text = 'an old\nletter';
    const mail = source.put('INBOX', '<old@example>', text);
    const { target, ledger, pass, rows } = journey(source);
    await pass();
    const [row] = rows('<old@example>');
    // As that release wrote it: over the bytes as they are.
    const before = createHash('sha256').update(bytes('<old@example>', text)).digest('hex');
    expect(contentHash(bytes('<old@example>', text))).not.toBe(before);
    await ledger.recordUpdate({ ...row!, contentHash: before });
    source.move(mail, 'Archive');
    await pass();
    await pass();
    expect(target.written).toEqual([`INBOX ${text}`]);
  });
});

/** ADR-0020, its amendment of 2026-10-03: *"Exchange builds the MIME of a message when it is asked for it, so … it may return other bytes: other boundaries"*. */
describe.each([
  ['over IMAP', () => new Imap()],
  ['over Graph', () => new Graph()],
])('an ordinary letter of an Exchange that builds its MIME anew, %s', (_how, mailbox) => {
  const built = (source: Imap | Graph): void => {
    let asked = 0;
    const fetch = source.fetch.bind(source);
    source.fetch = async (item: MailItem) => {
      const raw = await fetch(item);
      asked += 1;
      const mime = `Message-ID: ${item.messageId}\r\nContent-Type: multipart/mixed; boundary="_00${asked}_"\r\n\r\n--_00${asked}_\r\n\r\nhello\r\n--_00${asked}_--\r\n`;
      return { ...raw, rfc822: new TextEncoder().encode(mime) };
    };
  };
  it('that is put in another folder gets no second copy', async () => {
    const source = mailbox();
    built(source);
    source.folder('Archive');
    const mail = source.put('INBOX', '<ordinary@example>', 'hello');
    const { target, pass, ledger } = journey(source);
    await pass();
    await pass();
    source.move(mail, 'Archive');
    for (let n = 0; n < 3; n += 1) await pass();
    expect({ copies: target.size(), moves: (await ledger.listMoves(TENANT, MAPPING, 'email')).map(({ from, to }) => `${from} > ${to}`) }).toEqual({ copies: 1, moves: ['INBOX > Archive'] });
  });
  it('that was put away and back again gets no second copy beside the first', async () => {
    const source = mailbox();
    built(source);
    source.folder('Archive');
    const mail = source.put('INBOX', '<ordinary@example>', 'hello');
    const { target, pass } = journey(source);
    await pass();
    await pass();
    source.move(source.move(mail, 'Archive'), 'INBOX');
    for (let n = 0; n < 3; n += 1) await pass();
    expect(target.size()).toBe(1);
  });
});

describe('how often scans are read to know them', () => {
  it('each about once when a folder with sixty of them is numbered again', async () => {
    const source = new Imap();
    for (let n = 0; n < 60; n += 1) source.put('INBOX', SCAN, `page ${'x'.repeat(n)}`);
    const { pass } = journey(source);
    await pass();
    source.numberAgain('INBOX');
    source.fetched = [];
    await pass();
    expect(source.fetched.length).toBeLessThanOrEqual(60);
  });
  it('each about once when sixty of them are put in another folder', async () => {
    const source = new Imap();
    source.folder('Scans');
    const all = Array.from({ length: 60 }, (_, n) => source.put('INBOX', SCAN, `page ${'x'.repeat(n)}`));
    const { pass } = journey(source);
    await pass();
    for (const one of all) source.move(one, 'Scans');
    source.fetched = [];
    await pass();
    expect(source.fetched.length).toBeLessThanOrEqual(60);
  });
});

describe('a dozen scans put in another folder at Microsoft, and one of them deleted later', () => {
  it('asks about the copy of the one that was deleted, and of no other', async () => {
    const source = new Graph();
    source.folder('Scans');
    const all = Array.from({ length: 12 }, (_, n) => source.put('INBOX', SCAN, `page ${n}`));
    const { target, ledger, pass, open } = journey(source);
    await pass();
    await pass();
    const now = all.map((one) => source.move(one, 'Scans'));
    await pass();
    await pass();
    expect(await open()).toEqual([]);
    expect(target.written).toHaveLength(12);
    const wrong: string[] = [];
    for (const [n, ref] of now.entries()) {
      const row = await ledger.findBySourceRef(TENANT, MAPPING, 'email', ref);
      if (row && target.text.get(row.targetId) !== `page ${n}`) wrong.push(`page ${n} is on record as the copy of ${target.text.get(row.targetId)}`);
    }
    expect(wrong).toEqual([]);
  });
  it('and nobody is asked about one while others are there: then each has a line, and a press removes its copy', async () => {
    const source = new Graph();
    source.folder('Scans');
    const all = Array.from({ length: 12 }, (_, n) => source.put('INBOX', SCAN, `page ${n}`));
    const { target, ledger, pass, open } = journey(source);
    await pass();
    await pass();
    const now = all.map((one) => source.move(one, 'Scans'));
    await pass();
    await pass();
    for (const n of [3, 5, 7]) {
      source.drop(now[n]!);
      await pass();
      expect(await open(), `page ${n} was thrown away, and others are there`).toEqual([]);
    }
    for (const [n, one] of now.entries()) if (![3, 5, 7].includes(n)) source.drop(one);
    await pass();
    const lines = await open();
    expect(lines).toHaveLength(12);
    // The press itself, with all of its gates.
    const remover = Object.assign(target, { removeItem: async (id: string) => (target.loses(id), { kind: 'deleted' as const }) });
    for (const { naturalKeyHash: key } of lines) {
      expect(await applyDeletion({ tenantId: TENANT, mappingId: MAPPING, domain: 'email', ledger, target: remover, stillTheAuthority: async () => true }, key)).toMatchObject({ ok: true });
    }
    expect(target.holds()).toEqual([]);
  });
});

describe('a scan that came in beside one that had been put there, once that one is gone', () => {
  it('at Microsoft: is not copied a second time when somebody reads it', async () => {
    const source = new Graph();
    source.folder('INBOX');
    source.folder('Scans');
    const one = source.put('Scans', SCAN, 'one');
    const { target, pass } = journey(source);
    await pass();
    const there = source.move(one, 'INBOX');
    await pass();
    const two = source.put('INBOX', SCAN, 'two');
    await pass();
    source.drop(there);
    await pass();
    expect(target.written).toEqual(['Scans one', 'INBOX two']);
    source.mark(two, ['$seen']);
    await pass();
    await pass();
    expect({ written: target.written, two: target.marksOf('two') }).toEqual({ written: ['Scans one', 'INBOX two'], two: [['$seen']] });
  });
  it('over IMAP: is marked as read there when somebody reads it', async () => {
    const source = new Imap();
    source.folder('INBOX');
    source.folder('Scans');
    const one = source.put('Scans', SCAN, 'one');
    const { target, pass } = journey(source);
    await pass();
    await pass();
    const there = source.move(one, 'INBOX');
    await pass();
    const two = source.put('INBOX', SCAN, 'two');
    await pass();
    source.drop(there);
    source.mark(two, ['$seen']);
    await pass();
    await pass();
    expect({ written: target.written, two: target.marksOf('two') }).toEqual({ written: ['Scans one', 'INBOX two'], two: [['$seen']] });
  });
});

describe('after one scan was removed on its owner’s word', () => {
  it.each([
    ['over IMAP', () => new Imap()],
    ['at Microsoft', () => new Graph()],
  ])('%s: the next ones are copied, whichever folder they come into', async (_how, mailbox) => {
    const source = mailbox();
    source.folder('Trash');
    source.folder('Scans');
    source.folder('Projects');
    const one = source.put('INBOX', SCAN, 'one');
    const { target, ledger, pass, open } = journey(source);
    await pass();
    await pass();
    source.move(one, 'Trash');
    await pass();
    const [line] = await open();
    const remover = Object.assign(target, { removeItem: async (id: string) => (target.loses(id), { kind: 'deleted' as const }) });
    expect(await applyDeletion({ tenantId: TENANT, mappingId: MAPPING, domain: 'email', ledger, target: remover, stillTheAuthority: async () => true }, line!.naturalKeyHash)).toMatchObject({ ok: true });
    source.put('Scans', SCAN, 'two');
    source.put('Projects', SCAN, 'three');
    for (let n = 0; n < 3; n += 1) await pass();
    const failures = await ledger.listFailures(TENANT, MAPPING);
    expect({ holds: target.holds(), failures: failures.length }).toEqual({ holds: ['three', 'two'], failures: 0 });
  });
});

/** The line on *Deleted in the old account* whose copy is the only one of a letter that is still there, if any. */
const offeredThoughAlive = async (m: ReturnType<typeof journey>, source: Imap | Graph): Promise<string[]> => {
  const alive = [...source.boxes].filter(([path]) => path !== 'Trash').flatMap(([path, { list }]) => list.map(({ text }) => ({ path, text })));
  const wrong: string[] = [];
  for (const { naturalKeyHash: key } of await m.open()) {
    const row = (await m.ledger.find(TENANT, MAPPING, 'email', key))!;
    const text = m.target.text.get(row.targetId)!;
    const there = alive.find((one) => one.text === text);
    if (there && m.target.holds().filter((one) => one === text).length === 1) wrong.push(`${text}, which is in ${there.path}`);
  }
  return wrong;
};

describe('scans that are put in folders, more than can be read again', () => {
  it.each([8, 9, 10, 11, 12, 30])('at Microsoft, %s of them: nobody is asked to delete one that is there, for nothing was deleted', async (many) => {
    const source = new Graph();
    source.folder('Scans');
    source.folder('Projects');
    const all = Array.from({ length: many }, (_, n) => source.put('INBOX', SCAN, `page ${n + 1}`));
    const m = journey(source);
    await m.pass();
    await m.pass();
    const filed = all.map((one) => source.move(one, 'Scans'));
    await m.pass();
    await m.pass();
    const wrong: string[] = [];
    // And then, one a day, some of them to another folder.
    for (const one of filed.slice(-6)) {
      source.move(one, 'Projects');
      await m.pass();
      wrong.push(...(await offeredThoughAlive(m, source)));
    }
    expect(wrong).toEqual([]);
  });

  it('at Microsoft, after fifty ordinary letters that were put away the same day, two scans are enough', async () => {
    const source = new Graph();
    source.folder('Archive');
    source.folder('Scans');
    const mail = Array.from({ length: 50 }, (_, n) => source.put('INBOX', `<letter-${n}@example>`, `letter ${n}`));
    const scans = [1, 2, 3].map((n) => source.put('INBOX', SCAN, `page ${n}`));
    const m = journey(source);
    await m.pass();
    await m.pass();
    for (const one of mail) source.move(one, 'Archive');
    const filed = scans.map((one) => source.move(one, 'Scans'));
    await m.pass();
    await m.pass();
    const wrong: string[] = [];
    for (const one of filed) {
      source.drop(one);
      await m.pass();
      wrong.push(...(await offeredThoughAlive(m, source)));
      // Its owner says yes to what is asked, each time.
      for (const { naturalKeyHash: key } of await m.open()) {
        const row = (await m.ledger.find(TENANT, MAPPING, 'email', key))!;
        await m.ledger.applyDeletion(TENANT, MAPPING, 'email', key);
        m.target.loses(row.targetId);
      }
    }
    expect(wrong).toEqual([]);
  });

  it.each([
    ['that says sizes which are not those of the bytes', true],
    ['where all are as long', false],
  ])('over IMAP, at a server %s: what is thrown away from one folder is what is asked about', async (_which, guesses) => {
    const source = new Imap();
    if (guesses) {
      const list = source.listSince.bind(source);
      const more = (one: MailItem): MailItem => ({ ...one, size: one.size! + 7 });
      source.listSince = async (folder, cursor) => {
        const said = await list(folder, cursor);
        return { ...said, items: said.items.map(more), keywordChanges: said.keywordChanges.map(more), ...(said.sameIdHere ? { sameIdHere: said.sameIdHere.map(more) } : {}) };
      };
    }
    for (const path of ['Trash', 'Keep', 'Done']) source.folder(path);
    const all = Array.from({ length: 24 }, (_, n) => source.put('INBOX', SCAN, guesses ? `page ${'x'.repeat(n)}` : `page ${10 + n}`));
    const m = journey(source);
    await m.pass();
    await m.pass();
    all.forEach((one, n) => source.move(one, n % 2 === 0 ? 'Keep' : 'Done'));
    await m.pass();
    await m.pass();
    for (const one of source.handles('Done')) source.move(one, 'Trash');
    await m.pass();
    await m.pass();
    expect(await offeredThoughAlive(m, source)).toEqual([]);
  });
});

describe('how many ordinary letters that is', () => {
  it.each([
    ['over IMAP', () => new Imap()],
    ['over Graph', () => new Graph()],
  ])('120 letters put in another folder at an Exchange that builds their MIME anew, %s: none gets a second copy', async (_how, mailbox) => {
    const source = mailbox();
    let asked = 0;
    const fetch = source.fetch.bind(source);
    source.fetch = async (item: MailItem) => {
      asked += 1;
      return { ...(await fetch(item)), rfc822: new TextEncoder().encode(`Message-ID: ${item.messageId}\r\nContent-Type: multipart/mixed; boundary="_${1000 + asked}_"\r\n\r\nhello`) };
    };
    source.folder('Archive');
    const mail = Array.from({ length: 120 }, (_, n) => source.put('INBOX', `<letter-${n}@example>`, `letter ${n}`));
    const { target, pass, open } = journey(source);
    await pass();
    await pass();
    for (const one of mail) source.move(one, 'Archive');
    await pass();
    await pass();
    expect({ copies: target.size(), askedAsDeleted: (await open()).length }).toEqual({ copies: 120, askedAsDeleted: 0 });
  });
});

describe('two old accounts that get the scans of one scanner, into one new account', () => {
  it('each scan is copied', async () => {
    const [first, second] = [new Imap(), new Imap()];
    first.put('INBOX', SCAN, 'of the first');
    second.put('INBOX', SCAN, 'of the second');
    second.put('INBOX', SCAN, 'of the second too');
    const a = journey(first);
    await a.pass();
    const b = journey(second, a.target);
    await b.pass();
    await b.pass();
    expect(a.target.holds()).toEqual(['of the first', 'of the second', 'of the second too']);
  });
});

describe('a migration of the last ninety days', () => {
  it('copies a scan that comes in later, beside an older one', async () => {
    const source = new Imap();
    const list = source.listSince.bind(source);
    // A listing with a window does not see the whole folder, so it says neither (`imapflow-source.ts`).
    source.listSince = async (folder, cursor) => {
      const { alsoHere: _all, sameIdHere: _twins, ...rest } = await list(folder, cursor);
      return rest as never;
    };
    source.put('INBOX', SCAN, 'one');
    const m = journey(source);
    const pass = () =>
      runShadowPass({
        tenantId: TENANT, mappingId: MAPPING, source, target: m.target, ledger: m.ledger, cursors: m.cursors, sourceIsAuthorityOnExistence: true, stillTheAuthority: async () => true,
        window: { since: new Date('2026-10-01T00:00:00Z'), only: true },
      } as never);
    await pass();
    later();
    source.put('INBOX', SCAN, 'two');
    await pass();
    await pass();
    expect(m.target.holds()).toEqual(['one', 'two']);
  });
});

describe('a migration at Microsoft that an earlier build began', () => {
  it('gets the scans that build took for the first one', async () => {
    const source = new Graph();
    source.put('INBOX', SCAN, 'one');
    const m = journey(source);
    await m.pass();
    source.put('INBOX', SCAN, 'two');
    // The earlier build read past it, and made nothing of it.
    await m.cursors.set(TENANT, MAPPING, askedByAnEarlierReleaseKey('email'), { value: 'asked' });
    await m.cursors.set(TENANT, MAPPING, 'INBOX', (await source.listSince({ path: 'INBOX', specialUse: 'inbox' })).nextCursor);
    for (let n = 0; n < 3; n += 1) await m.pass();
    expect(m.target.holds()).toEqual(['one', 'two']);
  });
});

describe('two passes at once', () => {
  it('bring each scan once', async () => {
    let worst = 0;
    for (let round = 0; round < 60; round += 1) {
      const source = new Imap();
      for (const page of ['one', 'two', 'three']) source.put('INBOX', SCAN, page);
      const { target, pass } = journey(source);
      let at = round * 7919 + 1;
      const wait = () => new Promise((resolve) => setTimeout(resolve, (at = (at * 48271) % 2147483647) % 4));
      const fetch = source.fetch.bind(source);
      source.fetch = async (item) => (await wait(), fetch(item));
      await Promise.all([pass(), wait().then(() => pass())]);
      worst = Math.max(worst, target.size());
    }
    expect(worst).toBe(3);
  });

  it('and one that the other pass counted meanwhile keeps its row', async () => {
    const source = new Imap();
    const [zero] = ['zero', 'one'].map((page) => source.put('INBOX', SCAN, page));
    const { target, ledger, rows, pass } = journey(source);
    await pass();
    source.drop(zero!);
    // The other pass read this folder while the second scan was there, and this one after its owner threw it away.
    const box = source.folder('INBOX');
    const two = source.put('INBOX', SCAN, 'two');
    const then = [...box.list];
    source.drop(two);
    source.put('INBOX', SCAN, 'three');
    const other = journey(source, target, ledger);
    const fetch = source.fetch.bind(source);
    source.fetch = async (item) => {
      source.fetch = fetch;
      const now = box.list;
      box.list = then;
      await other.pass();
      box.list = now;
      return fetch(item);
    };
    await pass();
    expect(target.holds()).toEqual(['one', 'three', 'two', 'zero']);
    expect(rows().map(({ targetId }) => target.text.get(targetId)).sort(), 'and each has a row').toEqual(target.holds());
  });
});

describe('an ordinary letter whose copy was removed on its owner’s word, and that is put back in the old account', () => {
  const removed = async (source: Imap | Graph) => {
    source.folder('Trash');
    const mail = source.put('INBOX', '<erased@example>', 'personal');
    const m = journey(source);
    await m.pass();
    await m.pass();
    const inBin = source.move(mail, 'Trash');
    await m.pass();
    const [line] = await m.open();
    const remover = Object.assign(m.target, { removeItem: async (id: string) => (m.target.loses(id), { kind: 'deleted' as const }) });
    expect(await applyDeletion({ tenantId: TENANT, mappingId: MAPPING, domain: 'email', ledger: m.ledger, target: remover, stillTheAuthority: async () => true }, line!.naturalKeyHash)).toMatchObject({ ok: true });
    expect(m.target.size()).toBe(0);
    return { ...m, back: source.move(inBin, 'INBOX') };
  };
  it('stays away when one read of it fails', async () => {
    const source = new Imap();
    const { target, pass, back } = await removed(source);
    source.refuses = (handle, times) => handle === back && times === 1;
    for (let n = 0; n < 3; n += 1) await pass();
    expect(target.size()).toBe(0);
  });
  it.each([
    ['over IMAP', () => new Imap()],
    ['over Graph', () => new Graph()],
  ])('stays away at an Exchange that builds its MIME anew, %s', async (_how, mailbox) => {
    const source = mailbox();
    let asked = 0;
    const fetch = source.fetch.bind(source);
    source.fetch = async (item: MailItem) => {
      asked += 1;
      return { ...(await fetch(item)), rfc822: new TextEncoder().encode(`Message-ID: ${item.messageId}\r\nContent-Type: multipart/mixed; boundary="_${1000 + asked}_"\r\n\r\npersonal`) };
    };
    const { target, pass } = await removed(source);
    for (let n = 0; n < 3; n += 1) await pass();
    expect(target.size()).toBe(0);
  });
});

describe('at Microsoft, a scan that is deleted between two passes, while another comes into that folder', () => {
  it('is asked about, at the latest once the folder has none left', async () => {
    const source = new Graph();
    const one = source.put('INBOX', SCAN, 'one');
    const two = source.put('INBOX', SCAN, 'two');
    const { target, ledger, pass, open } = journey(source);
    await pass();
    await pass();
    source.drop(one);
    const three = source.put('INBOX', SCAN, 'three');
    await pass();
    source.drop(two);
    source.drop(three);
    for (let n = 0; n < 3; n += 1) await pass();
    const asked = await Promise.all((await open()).map(async ({ naturalKeyHash: key }) => target.text.get((await ledger.find(TENANT, MAPPING, 'email', key))!.targetId)));
    expect(asked.sort()).toEqual(['one', 'three', 'two']);
  });
});

describe.each(mailboxes)('an ordinary letter is no one of several, %s', (_how, mailbox) => {
  const LETTER = '<ordinary@example.org>';
  it('where it could not be copied, was thrown away, and is put back', async () => {
    const source = mailbox();
    source.folder('Trash');
    const at = new Date().toISOString();
    const letter = source.put('Sent', LETTER, 'hello', [], at);
    const { target, ledger, rows, pass } = journey(source);
    const upsert = target.upsertEmail.bind(target);
    target.upsertEmail = () => Promise.reject(new Error('NO [TOOBIG]'));
    await pass();
    target.upsertEmail = upsert;
    source.move(letter, 'Trash');
    for (let n = 0; n < 3; n += 1) await pass();
    source.put('Sent', LETTER, 'hello', [], at);
    for (let n = 0; n < 2; n += 1) await pass();
    expect(target.holds()).toEqual(['hello']);
    expect(rows(LETTER).some(isOneOfSeveral)).toBe(false);
    expect(await ledger.listFailures(TENANT, MAPPING)).toEqual([]);
  });

  it('where it was filed, and is copied back with a new date', async () => {
    const source = mailbox();
    for (const path of ['INBOX', 'Projects']) source.folder(path);
    const letter = source.put('INBOX', LETTER, 'hello');
    const { target, rows, pass } = journey(source);
    await pass();
    const filed = source.move(letter, 'Projects');
    await pass();
    source.put('INBOX', LETTER, 'hello', []);
    source.mark(filed, ['$seen']);
    for (let n = 0; n < 3; n += 1) await pass();
    expect(target.holds(), 'one in each of its two folders').toEqual(['hello', 'hello']);
    expect(rows(LETTER).some(isOneOfSeveral)).toBe(false);
  });
});

describe('an ordinary letter to oneself, which says something else in *Sent* than where it came in', () => {
  const OWN = '<to-myself@example.org>';
  it('has a copy in each, as it always had, and is read for nothing else, also where *Sent* is read first', async () => {
    const source = new Imap();
    source.folder('Sent');
    source.put('INBOX', OWN, 'as it came in');
    const { target, rows, pass } = journey(source);
    await pass();
    const sent = source.put('Sent', OWN, 'as it was sent');
    source.fetched = [];
    await pass();
    expect(source.fetched).toEqual([sent]);
    expect(target.holds()).toEqual(['as it came in', 'as it was sent']);
    expect(rows(OWN).some(isOneOfSeveral)).toBe(false);
  });

  it('and where somebody files the one that came in as well, after they threw the sent one away, it has a copy there', async () => {
    const source = new Imap();
    source.folder('Archive');
    const at = new Date().toISOString();
    const sent = source.put('Sent', OWN, 'as it was sent', [], at);
    source.put('INBOX', OWN, 'as it came in', [], at);
    const { target, rows, pass } = journey(source);
    await pass();
    source.drop(sent);
    source.put('Archive', OWN, 'as it came in', [], at);
    for (let n = 0; n < 2; n += 1) await pass();
    expect(target.holds()).toEqual(['as it came in', 'as it came in', 'as it was sent']);
    expect(rows(OWN).map(({ collection, movedToCollection }) => [collection, movedToCollection]).sort()).toEqual([['Archive', undefined], ['INBOX', undefined], ['Sent', undefined]]);
    expect(rows(OWN).some(isOneOfSeveral)).toBe(false);
  });
});

it('after the update a letter to oneself is read once for it, and told as what it was', async () => {
  const source = new Imap();
  const own = '<to-myself@example.org>';
  source.put('Sent', own, 'sent');
  source.put('INBOX', own, 'and as it came in');
  const { ledger, cursors, rows, pass } = journey(source);
  await pass();
  // As alpha.59 wrote it: how long each was, and not when it came in.
  for (const [key, row] of ledger.rows) {
    const text = row.collection === 'Sent' ? 'sent' : 'and as it came in';
    ledger.rows.set(key, { ...row, arrivedAt: undefined, sizeBytes: bytes(own, text).byteLength });
  }
  await cursors.set(TENANT, MAPPING, askedByAnEarlierReleaseKey('email'), { value: 'asked' });
  source.fetched = [];
  for (let n = 0; n < 3; n += 1) expect(await pass()).toMatchObject({ created: 0, moved: 0 });
  expect(source.fetched).toEqual(['Sent:1', 'INBOX:1']);
  source.fetched = [];
  await cursors.clear(TENANT, MAPPING);
  for (let n = 0; n < 2; n += 1) await pass();
  expect(source.fetched, 'and not again where all of it is read once more').toEqual([]);
  expect(rows(own)).toHaveLength(2);
});

describe('a mail server that gives the number of one scan to another', () => {
  const given = async () => {
    const source = new Imap();
    const [, , three] = ['one', 'two', 'three'].map((page) => source.put('INBOX', SCAN, page));
    const m = journey(source);
    await m.pass();
    source.drop(three!);
    await m.pass();
    source.numberAgain('INBOX');
    await m.pass();
    return { source, ...m, four: source.put('INBOX', SCAN, 'four') };
  };
  it('has the new one copied, and once', async () => {
    const { target, pass, four } = await given();
    expect(four, 'the number that the third one had').toBe('INBOX:3');
    for (let n = 0; n < 3; n += 1) await pass();
    expect(target.written).toEqual(['INBOX one', 'INBOX two', 'INBOX three', 'INBOX four']);
  });
  it('has its mark on its own copy', async () => {
    const { source, target, pass, four } = await given();
    await pass();
    source.mark(four, ['$seen']);
    await pass();
    expect([target.marksOf('three'), target.marksOf('four')]).toEqual([[[]], [['$seen']]]);
  });
  it('and one that is put in a folder where another one had its number is told as moved there, with its own copy', async () => {
    const source = new Imap();
    source.put('Sent', SCAN, 'two');
    const one = source.put('Scans', SCAN, 'one');
    later(1);
    const three = source.put('Projects', SCAN, 'three');
    const { target, rows, pass } = journey(source);
    await pass();
    source.drop(one);
    source.numberAgain('Scans');
    await pass();
    expect(source.move(three, 'Scans')).toBe(one);
    source.mark(one, ['$seen']);
    for (let n = 0; n < 2; n += 1) await pass();
    expect(target.written).toHaveLength(3);
    expect(rows().filter(({ movedToCollection }) => movedToCollection === 'Scans').map(({ targetId }) => target.text.get(targetId))).toEqual(['three']);
  });
  it('and a letter that is alone by now keeps its own copy, also where it has the number of one that is gone', async () => {
    const source = new Imap();
    const one = source.put('INBOX', SCAN, 'one');
    source.put('INBOX', SCAN, 'two');
    const { target, pass } = journey(source);
    await pass();
    source.drop(one);
    source.numberAgain('INBOX');
    await pass();
    source.mark('INBOX:1', ['$seen']);
    await pass();
    expect([target.marksOf('one'), target.marksOf('two')]).toEqual([[[]], [['$seen']]]);
  });
});

describe.each(mailboxes)('scans that lie one in each folder, %s', (_how, mailbox) => {
  it('one is thrown away, and another put in its folder: nobody is asked about the only copy of that one', async () => {
    const source = mailbox();
    const three = source.put('Sent', SCAN, 'three');
    const six = source.put('Scans', SCAN, 'six');
    const { target, pass, open, ledger } = journey(source);
    await pass();
    source.drop(three);
    source.move(six, 'Sent');
    for (let n = 0; n < 3; n += 1) await pass();
    const asked = await Promise.all((await open()).map(async ({ naturalKeyHash: key }) => target.text.get((await ledger.find(TENANT, MAPPING, 'email', key))!.targetId)));
    expect(asked).not.toContain('six');
    expect(target.holds()).toEqual(['six', 'three']);
  });

  it('one goes to another folder, and a new one comes into its own: it is copied', async () => {
    const source = mailbox();
    source.folder('INBOX');
    const one = source.put('Projects', SCAN, 'one');
    const { target, pass } = journey(source);
    await pass();
    source.move(one, 'INBOX');
    await pass();
    source.put('Projects', SCAN, 'two');
    for (let n = 0; n < 2; n += 1) await pass();
    expect(target.holds()).toEqual(['one', 'two']);
  });

  it('one that came in long ago is met only after the other is gone: it is copied, and not told as the other one that moved', async () => {
    const source = mailbox();
    const long = new Date(Date.now() - 86_400_000).toISOString();
    source.folder('Projects');
    const one = source.put('Scans', SCAN, 'one');
    const { target, rows, pass } = journey(source);
    await pass();
    // Its folder could not be opened until now, or its owner put it there from a file.
    source.drop(one);
    source.put('Projects', SCAN, 'two', [], long);
    for (let n = 0; n < 2; n += 1) await pass();
    expect(target.holds()).toEqual(['one', 'two']);
    expect(rows().map(({ movedToCollection }) => movedToCollection).filter((to) => to === 'Projects')).toEqual([]);
  });
});

describe.each(mailboxes)('what is read for it, %s', (_how, mailbox) => {
  it('nothing on a quiet day, also where some of them moved', async () => {
    const source = mailbox();
    source.folder('Scans');
    const [, two, three] = ['one', 'two', 'three'].map((page) => source.put('INBOX', SCAN, page));
    const { target, pass } = journey(source);
    await pass();
    source.move(two!, 'Scans');
    await pass();
    source.move(three!, 'Scans');
    await pass();
    source.fetched = [];
    for (let n = 0; n < 3; n += 1) expect(await pass()).toMatchObject({ created: 0, moved: 0 });
    expect(source.fetched).toEqual([]);
    expect(target.holds()).toEqual(['one', 'three', 'two']);
  });

  it('an ordinary letter that a mail program gave a new date where it filed it is read once, and told as moved', async () => {
    const source = mailbox();
    source.folder('Archive');
    const letter = source.put('INBOX', '<ordinary@example.org>', 'hello');
    const { target, rows, pass } = journey(source);
    await pass();
    source.drop(letter);
    const filed = source.put('Archive', '<ordinary@example.org>', 'hello');
    source.fetched = [];
    await pass();
    source.mark(filed, ['$seen']);
    for (let n = 0; n < 3; n += 1) await pass();
    expect(source.fetched).toEqual([filed]);
    expect(target.holds()).toEqual(['hello']);
    expect(rows('<ordinary@example.org>')).toMatchObject([{ movedToCollection: 'Archive' }]);
  });
});

it('a letter with a new date that cannot be read at first is told as moved once it can, and its failure is over', async () => {
  const source = new Imap();
  source.folder('Archive');
  const letter = source.put('INBOX', '<ordinary@example.org>', 'hello');
  const { target, ledger, rows, pass } = journey(source);
  await pass();
  source.drop(letter);
  source.put('Archive', '<ordinary@example.org>', 'hello');
  source.refuses = () => true;
  await pass();
  source.refuses = () => false;
  await pass();
  expect(target.holds()).toEqual(['hello']);
  expect(await ledger.listFailures(TENANT, MAPPING)).toEqual([]);
  expect(rows('<ordinary@example.org>').filter(({ status }) => status === 'copied')).toMatchObject([{ movedToCollection: 'Archive' }]);
});

it('and one that can be read right after is told as moved on the same pass', async () => {
  const source = new Imap();
  source.folder('Archive');
  const letter = source.put('INBOX', '<ordinary@example.org>', 'hello');
  const { target, rows, pass } = journey(source);
  await pass();
  source.drop(letter);
  source.put('Archive', '<ordinary@example.org>', 'hello');
  source.refuses = (_handle, times) => times === 1;
  await pass();
  expect(target.holds()).toEqual(['hello']);
  expect(rows('<ordinary@example.org>')).toMatchObject([{ movedToCollection: 'Archive' }]);
});

describe.each(mailboxes)('a scan that is copied into a second folder, %s', (_how, mailbox) => {
  it.each([
    ['read after its own', ['INBOX', 'Scans']],
    ['read before its own', ['Scans', 'INBOX']],
  ])('has a copy in each, also where that folder is %s', async (_when, order) => {
    const source = mailbox();
    for (const path of order) source.folder(path);
    const at = new Date().toISOString();
    for (const page of ['one', 'two']) source.put('INBOX', SCAN, page, [], at);
    const { target, rows, pass } = journey(source);
    await pass();
    source.put('Scans', SCAN, 'two', [], at);
    for (let n = 0; n < 2; n += 1) await pass();
    expect(target.holds()).toEqual(['one', 'two', 'two']);
    expect(rows().map(({ movedToCollection }) => movedToCollection)).toEqual([undefined, undefined, undefined]);
  });
});

describe.each(mailboxes)('a scan that is filed and then copied back, %s', (_how, mailbox) => {
  it.each([
    ['beside another one, and its folder is read first', 'INBOX', ['INBOX', 'Scans']],
    ['beside another one, and its folder is read last', 'INBOX', ['Scans', 'INBOX']],
    ['alone in its folder, which is read first', 'Sent', ['INBOX', 'Scans']],
    ['alone in its folder, which is read last', 'Sent', ['Scans', 'INBOX']],
  ])('has a copy in each: %s', async (_where, besides, order) => {
    const source = mailbox();
    source.folder('Sent');
    for (const path of order) source.folder(path);
    const at = new Date().toISOString();
    source.put(besides, SCAN, 'two', [], at);
    const one = source.put('INBOX', SCAN, 'one', [], at);
    const { target, rows, pass } = journey(source);
    await pass();
    source.move(one, 'Scans');
    for (let n = 0; n < 2; n += 1) await pass();
    expect(rows().filter(({ movedToCollection }) => movedToCollection === 'Scans')).toHaveLength(1);
    source.put('INBOX', SCAN, 'one', [], at);
    for (let n = 0; n < 3; n += 1) await pass();
    expect(target.holds()).toEqual(['one', 'one', 'two']);
    source.fetched = [];
    await pass();
    expect(source.fetched, 'and nothing is read for it on a quiet day').toEqual([]);
  });
});

it('a scan that lies in two folders, and that an earlier release told as moved from the one to the other, has a copy in each', async () => {
  const source = new Imap();
  source.folder('Scans');
  const at = new Date().toISOString();
  for (const page of ['one', 'two']) source.put('INBOX', SCAN, page, [], at);
  const { target, ledger, cursors, rows, pass } = journey(source);
  await pass();
  const there = source.put('Scans', SCAN, 'one', [], at);
  await cursors.set(TENANT, MAPPING, 'Scans', (await source.listSince({ path: 'Scans', specialUse: 'normal' })).nextCursor);
  await ledger.recordMove(TENANT, MAPPING, 'email', naturalKeyHash(SCAN), 'Scans', undefined, undefined, false);
  await ledger.recordMovedRef(TENANT, MAPPING, 'email', naturalKeyHash(SCAN), there);
  for (let n = 0; n < 3; n += 1) await pass();
  expect(target.holds()).toEqual(['one', 'one', 'two']);
  expect(rows().map(({ movedToCollection }) => movedToCollection)).toEqual([undefined, undefined, undefined]);
});

it('of more than twenty scanners, each of which gives all its scans one id, every scan keeps its own copy when the server gave its numbers out anew and nobody heard', async () => {
  const source = new Imap();
  for (let n = 1; n <= 25; n += 1) {
    for (const page of ['one', 'two']) {
      source.put('INBOX', `<scan-${n}@printer>`, `${page} of ${n}`);
      later();
    }
  }
  const { target, cursors, pass } = journey(source);
  for (let n = 0; n < 2; n += 1) await pass();
  const held = target.holds();
  expect(held).toHaveLength(50);
  // As after *Try again*: no pass knows any more which numbers it saw. And each of them is the other scan's now.
  const { list } = source.folder('INBOX');
  for (let n = 0; n < list.length; n += 2) list.splice(n, 2, list[n + 1]!, list[n]!);
  source.numberAgain('INBOX');
  await cursors.forget(TENANT, MAPPING, 'INBOX');
  for (let n = 0; n < 2; n += 1) await pass();
  expect(target.holds()).toEqual(held);
  source.mark('INBOX:50', ['$seen']);
  await pass();
  expect([target.marksOf('one of 25'), target.marksOf('two of 25')]).toEqual([[['$seen']], [[]]]);
});

it('a scan that is copied to another folder on the day that its own was numbered again has a copy in each', async () => {
  const source = new Imap();
  const before = source.put('INBOX', '<another@example.org>', 'another');
  const at = new Date().toISOString();
  source.put('INBOX', SCAN, 'two', [], at);
  source.put('Projects', SCAN, 'one');
  const { target, pass, rows } = journey(source);
  await pass();
  source.drop(before);
  source.numberAgain('INBOX');
  source.put('Projects', SCAN, 'two', [], at);
  for (let n = 0; n < 2; n += 1) await pass();
  expect(target.holds()).toEqual(['another', 'one', 'two', 'two']);
  expect(rows().map(({ movedToCollection }) => movedToCollection)).toEqual(rows().map(() => undefined));
});

describe('whether a scan was read', () => {
  it('goes to no other, where it was put in the folder of that one', async () => {
    const source = new Imap();
    source.put('Sent', SCAN, 'one', ['$seen']);
    source.put('Sent', SCAN, 'two', ['$seen']);
    const three = source.put('INBOX', SCAN, 'three');
    const { target, pass } = journey(source);
    await pass();
    source.move(three, 'Sent');
    for (let n = 0; n < 3; n += 1) {
      await pass();
      expect([target.marksOf('one'), target.marksOf('two')]).toEqual([[['$seen']], [['$seen']]]);
    }
  });

  it('goes to it also where its folder was numbered again when it was still alone there', async () => {
    const source = new Imap();
    const before = source.put('INBOX', '<another@example.org>', 'another');
    source.put('INBOX', SCAN, 'one');
    const { target, pass } = journey(source);
    await pass();
    source.drop(before);
    source.numberAgain('INBOX');
    await pass();
    source.put('INBOX', SCAN, 'two');
    await pass();
    source.mark('INBOX:1', ['$seen']);
    await pass();
    expect([target.marksOf('one'), target.marksOf('two')]).toEqual([[['$seen']], [[]]]);
  });
});

describe('two scans that say the very same', () => {
  it('each have a copy where they came in before the server numbered their folder again', async () => {
    const source = new Imap();
    source.put('INBOX', '<another@example.org>', 'another');
    const { target, pass } = journey(source);
    await pass();
    source.numberAgain('INBOX');
    for (let n = 0; n < 2; n += 1) source.put('INBOX', SCAN, 'the very same');
    await pass();
    expect(target.holds()).toEqual(['another', 'the very same', 'the very same']);
  });

  it.each([
    ['its own folder is read first', ['Scans', 'INBOX', 'Projects']],
    ['its own folder is read last', ['INBOX', 'Projects', 'Scans']],
  ])('each have a copy where one of them was filed in two folders, and %s', async (_when, order) => {
    const source = new Imap();
    for (const path of order) source.folder(path);
    const at = new Date().toISOString();
    source.put('Scans', SCAN, 'another', [], at);
    const same = source.put('Scans', SCAN, 'the very same', [], at);
    const { target, pass } = journey(source);
    await pass();
    source.drop(same);
    for (const path of ['INBOX', 'Projects']) {
      source.put(path, SCAN, `and one more, in ${path}`);
      source.put(path, SCAN, 'the very same', [], at);
    }
    await pass();
    expect(target.holds()).toEqual(['and one more, in INBOX', 'and one more, in Projects', 'another', 'the very same', 'the very same']);
  });
});

describe.each(mailboxes)('a scan that comes in after the copy of another one was removed on its owner’s word, %s', (_how, mailbox) => {
  it.each([
    ['another folder', 'Sent', 0],
    ['another folder', 'Sent', 1],
    ['its own folder', 'Scans', 0],
    ['its own folder', 'Scans', 1],
  ])('is copied, also where that other one is back in %s (%s, %i passes before it)', async (_where, back, passes) => {
    const source = mailbox();
    for (const path of ['Sent', 'Scans', 'Projects', 'Trash']) source.folder(path);
    const one = source.put('Scans', SCAN, 'one');
    const { target, ledger, pass, open } = journey(source);
    await pass();
    const inBin = source.move(one, 'Trash');
    await pass();
    const [line] = await open();
    const remover = Object.assign(target, { removeItem: async (id: string) => (target.loses(id), { kind: 'deleted' as const }) });
    expect(await applyDeletion({ tenantId: TENANT, mappingId: MAPPING, domain: 'email', ledger, target: remover, stillTheAuthority: async () => true }, line!.naturalKeyHash)).toMatchObject({ ok: true });
    source.move(inBin, back);
    for (let n = 0; n < passes; n += 1) await pass();
    source.put('Projects', SCAN, 'two');
    for (let n = 0; n < 3; n += 1) await pass();
    expect(target.holds(), 'and the one that its owner had removed stays away').toEqual(['two']);
  });
});

it('the scans of thirty scanners in one folder are told apart, each of them', async () => {
  const source = new Imap();
  const ids = Array.from({ length: 30 }, (_, n) => `<always@scanner-${n}.example>`);
  const first = ids.map((id) => source.put('INBOX', id, `one of ${id}`));
  for (const id of ids) source.put('INBOX', id, `two of ${id}`);
  const { target, pass } = journey(source);
  await pass();
  for (const handle of first) source.drop(handle);
  source.numberAgain('INBOX');
  for (const id of ids) source.put('INBOX', id, `three of ${id}`);
  for (let n = 0; n < 2; n += 1) await pass();
  expect(target.size()).toBe(90);
});

describe('a mail server whose letters are all others now: each has a new number, a new date and other bytes', () => {
  // As where an old provider moved its accounts to another program, which writes each letter anew.
  const moved = async (many: number) => {
    const source = new Imap();
    for (let n = 1; n <= many; n += 1) source.put('INBOX', `<${n}@example.org>`, `letter ${n}`);
    const m = journey(source);
    await m.pass();
    later(600);
    source.numberAgain('INBOX');
    for (const one of source.folder('INBOX').list) Object.assign(one, { at: new Date().toISOString(), text: `${one.text}, written anew` });
    source.fetched = [];
    await m.pass();
    return { source, ...m };
  };
  it('is asked about a few of them, and the rest is ordinary mail', async () => {
    const { source, target, pass } = await moved(60);
    // Each of those is read to see whether it is the same one, and once more to copy it.
    expect([new Set(source.fetched).size, target.size()]).toEqual([20, 80]);
    source.fetched = [];
    for (let n = 0; n < 2; n += 1) await pass();
    expect([source.fetched.length, target.size()], 'and not a few more on each pass').toEqual([0, 80]);
  });
});

describe('a folder of scans on the first day', () => {
  it('has each of them read once, and its books too', async () => {
    const source = new Imap();
    for (let n = 1; n <= 40; n += 1) source.put('INBOX', SCAN, n % 10 === 0 ? 'the very same' : `page ${n}`);
    const { target, ledger, pass } = journey(source);
    const placesOf = ledger.placesOf.bind(ledger);
    let asked = 0;
    ledger.placesOf = (...args) => ((asked += 1), placesOf(...args));
    await pass();
    expect(source.fetched).toHaveLength(40);
    expect(target.size()).toBe(40);
    expect(asked, 'the rows under their Message-ID').toBeLessThan(10);
  });
});

describe.each(mailboxes)('a scan that the new account refuses, %s', (_how, mailbox) => {
  it('is copied once it can be, and is a failure no more, also where somebody put it in another folder meanwhile', async () => {
    const source = mailbox();
    source.folder('Scans');
    const [, two] = ['one', 'two'].map((page) => source.put('INBOX', SCAN, page));
    const { target, ledger, pass } = journey(source);
    const upsert = target.upsertEmail.bind(target);
    target.upsertEmail = async (...asked) => {
      if (new TextDecoder().decode(asked[1].rfc822).endsWith('two')) throw new Error('NO [TOOBIG]');
      return upsert(...asked);
    };
    await pass();
    expect(await ledger.listFailures(TENANT, MAPPING)).toHaveLength(1);
    target.upsertEmail = upsert;
    source.move(two!, 'Scans');
    for (let n = 0; n < 2; n += 1) await pass();
    expect(target.holds()).toEqual(['one', 'two']);
    expect(await ledger.listFailures(TENANT, MAPPING)).toEqual([]);
  });

  it.each([0, 3])('and is thrown away with the one before it: the next one is copied, also %i passes later', async (passes) => {
    const source = mailbox();
    for (const path of ['INBOX', 'Scans', 'Projects']) source.folder(path);
    const one = source.put('INBOX', SCAN, 'one');
    const { target, ledger, pass } = journey(source);
    const upsert = target.upsertEmail.bind(target);
    target.upsertEmail = async (...asked) => {
      if (new TextDecoder().decode(asked[1].rfc822).endsWith('two')) throw new Error('NO [TOOBIG]');
      return upsert(...asked);
    };
    await pass();
    const two = source.put('Scans', SCAN, 'two');
    await pass();
    expect(await ledger.listFailures(TENANT, MAPPING)).toHaveLength(1);
    for (const gone of [one, two]) source.drop(gone);
    for (let n = 0; n < passes; n += 1) await pass();
    source.put('Projects', SCAN, 'three');
    for (let n = 0; n < 3; n += 1) await pass();
    expect(target.holds()).toEqual(['one', 'three']);
    expect(await ledger.listFailures(TENANT, MAPPING)).toEqual([]);
  });

  it('has a copy in each folder once it can be copied, where it was put in two others meanwhile', async () => {
    const source = mailbox();
    for (const path of ['INBOX', 'Scans', 'Projects']) source.folder(path);
    const at = new Date().toISOString();
    source.put('Scans', SCAN, 'one');
    const two = source.put('Projects', SCAN, 'two', [], at);
    const { target, ledger, pass } = journey(source);
    const upsert = target.upsertEmail.bind(target);
    target.upsertEmail = async (...asked) => {
      if (new TextDecoder().decode(asked[1].rfc822).endsWith('two')) throw new Error('NO [TOOBIG]');
      return upsert(...asked);
    };
    await pass();
    target.upsertEmail = upsert;
    source.drop(two);
    for (const path of ['INBOX', 'Scans']) source.put(path, SCAN, 'two', [], at);
    source.put('INBOX', SCAN, 'three');
    for (let n = 0; n < 4; n += 1) await pass();
    expect(target.holds()).toEqual(['one', 'three', 'two', 'two']);
    expect(await ledger.listFailures(TENANT, MAPPING)).toEqual([]);
  });

  it.each([
    ['others are there', ['one', 'two', 'three'], []],
    ['it was the only one, and another came into its folder', ['two'], ['three', 'four']],
  ])('is a failure no more once it is thrown away, where %s', async (_where, there, later) => {
    const source = mailbox();
    source.folder('Scans');
    const two = there.map((page) => source.put('INBOX', SCAN, page))[there.indexOf('two')];
    const { target, ledger, pass } = journey(source);
    const upsert = target.upsertEmail.bind(target);
    target.upsertEmail = async (...asked) => {
      if (new TextDecoder().decode(asked[1].rfc822).endsWith('two')) throw new Error('NO [TOOBIG]');
      return upsert(...asked);
    };
    await pass();
    expect(await ledger.listFailures(TENANT, MAPPING)).toHaveLength(1);
    source.drop(two!);
    for (const [n, page] of later.entries()) source.put(n === 0 ? 'INBOX' : 'Scans', SCAN, page);
    for (let n = 0; n < 4; n += 1) await pass();
    expect(await ledger.listFailures(TENANT, MAPPING)).toEqual([]);
    expect(target.holds()).toEqual([...there, ...later].filter((page) => page !== 'two').sort());
  });
});

it('at Microsoft, a scan that could not be copied is a failure no more once it is gone, also where the pass that heard of it was cut off', async () => {
  const source = new Graph();
  for (const page of ['one', 'three']) source.put('INBOX', SCAN, page);
  const { target, ledger, pass } = journey(source);
  const upsert = target.upsertEmail.bind(target);
  target.upsertEmail = async (...asked) => {
    if (new TextDecoder().decode(asked[1].rfc822).endsWith('two')) throw new Error('NO [TOOBIG]');
    return upsert(...asked);
  };
  await pass();
  const two = source.put('INBOX', SCAN, 'two');
  await pass();
  expect(await ledger.listFailures(TENANT, MAPPING)).toHaveLength(1);
  source.drop(two);
  // It says once what left, and that pass came to no end.
  source.folder('INBOX').gone.length = 0;
  for (let n = 0; n < 4; n += 1) await pass();
  expect(await ledger.listFailures(TENANT, MAPPING)).toEqual([]);
});

describe('over IMAP, two scans of which one is thrown away', () => {
  it('nobody is asked while the other is there, and then about each', async () => {
    const source = new Imap();
    source.folder('Trash');
    source.folder('Scans');
    const [one, two] = ['one', 'two'].map((page) => source.put('INBOX', SCAN, page));
    const { pass, open } = journey(source);
    await pass();
    const nothingIsAsked = async () => {
      for (let n = 0; n < 2; n += 1) expect((await pass()).deletions).toBeUndefined();
      expect(await open()).toEqual([]);
    };
    source.move(one!, 'Trash');
    const filed = source.move(two!, 'Scans');
    await nothingIsAsked();
    source.move(filed, 'Trash');
    await pass();
    expect(await open()).toHaveLength(2);
  });
});

describe('two versions of one letter that is being written', () => {
  it.each([
    ['in a folder of drafts by its role', 'Concepten', 'drafts', []],
    ['in a folder that is called so', 'Drafts', 'normal', []],
    ['in another folder, by its mark', 'Notes', 'normal', ['$draft']],
  ] as const)('have one copy, as they always had: %s', async (_where, path, use, marks) => {
    const source = new Imap();
    source.folder(path, use);
    for (const says of ['a first try', 'a second try']) {
      source.put(path, SCAN, says, [...marks]);
      later(2);
    }
    const { target, rows, pass } = journey(source);
    // One from before, and the pass that copied it was cut off right then.
    const item = { messageId: SCAN, folder: { path, specialUse: use }, keywords: [...marks], receivedAt: new Date().toISOString(), sourceRef: 'none' };
    await target.upsertEmail(await target.ensureMailbox(item.folder), { item, rfc822: bytes(SCAN, 'before') }, []);
    for (let n = 0; n < 3; n += 1) await pass();
    expect(target.size()).toBe(1);
    expect(rows().some(isOneOfSeveral)).toBe(false);
  });
});

it('a letter without a Message-ID in the folder does not shift the numbers of the others', async () => {
  const source = new Imap();
  source.put('INBOX', '', 'no number of its own');
  const at = new Date().toISOString();
  for (const page of ['one', 'two']) source.put('INBOX', SCAN, page, [], at);
  const { target, pass } = journey(source);
  await pass();
  source.put('Scans', SCAN, 'two', [], at);
  for (let n = 0; n < 2; n += 1) await pass();
  expect(target.holds().filter((says) => says === 'two')).toHaveLength(2);
});
