// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * AN OLD ACCOUNT AND A NEW ONE IN WHICH SOMEBODY LIVES (workplan 0190 T8, 2027-01-02), for each kind of data: what lies there, and what its owner may do
 * there next, thrown with dice. The passes and the writers over the new account are the real ones, over this repository's servers in memory.
 *
 * EACH THING SAYS SOMETHING THAT NOTHING ELSE SAYS, and a change says something new. So whether a content is still anywhere can be asked of both accounts
 * without knowing under which name, number or key it lies. What its owner wrote over in the old account themselves is `replaced`: nobody owes them
 * that version any more, also where a copy of it still says it in a second folder.
 */

import { type DiscoveryDomain, type FileFolder, type FileSource, type MailKeyword, type RawFileItem } from '@openmig/shared';
import { CalDAVSource } from '../../../connectors/src/caldav-source.ts';
import { CarddavSource } from '../../../connectors/src/carddav-source.ts';
import { JmapTargetWriter } from '../../../connectors/src/jmap-target.ts';
import { FAKE_CALDAV_URL, FAKE_HOME, GoogleLikeCalDav } from '../../../connectors/src/__testing__/google-like-caldav.ts';
import { mailAccountOverJmap } from '../../../connectors/src/__testing__/mail-account-over-jmap.ts';
import { CalDAVTargetWriter } from '../../../engines/src/caldav-target-writer.ts';
import { CardDAVTargetWriter } from '../../../engines/src/carddav-target-writer.ts';
import type { Ledger, MappingId, TenantId } from '@openmig/shared';
import { BOOKS, OldBooks } from './address-books.ts';
import { DavAccount, DAV_ACCOUNT_URL } from './dav-account.ts';
import { cirruxDrive, webdavFiles } from './file-accounts.ts';
import { bytes, Imap } from './mailboxes-with-letters.ts';

/** Dice that fall the same way for the same seed. */
export class Dice {
  #state: number;
  constructor(seed: number) {
    this.#state = (seed * 2_654_435_761) >>> 0 || 1;
  }
  /** From 0 up to 1 (mulberry32). */
  next(): number {
    this.#state = (this.#state + 0x6d2b79f5) >>> 0;
    let t = this.#state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  }
  below(n: number): number {
    return Math.floor(this.next() * n);
  }
  chance(p: number): boolean {
    return this.next() < p;
  }
  one<T>(of: ReadonlyArray<T>): T | undefined {
    return of[this.below(of.length)];
  }
}

/** What somebody did, in words for a test that failed, or undefined where there was nothing to do it with. */
type Did = string | undefined;
export type Act = (dice: Dice) => Did;

export interface OldAccount {
  /** What it holds outside its bin. */
  readonly live: () => string[];
  readonly acts: Readonly<Record<string, Act>>;
  /** Collections that it does not open now, and those of which it lists a part alone and says nothing of that. */
  readonly refuses: Set<string>;
  readonly lies: Set<string>;
  readonly collections: () => string[];
  readonly source: unknown;
}
export interface NewAccount {
  /** What it holds outside its bin. */
  readonly live: () => string[];
  /** The ids that the writer knows each thing there by. */
  readonly ids: () => string[];
  /** The id that a thing had when it was put there, where a server gives it another one later. */
  readonly firstId?: (id: string) => string;
  /** What its owner made, or wrote on, there, or was there before. */
  readonly theirs: () => string[];
  readonly acts: Readonly<Record<string, Act>>;
  readonly places: () => string[];
  /** Of the folders that its owner made there, or gave a name, those that are gone, and not by them. */
  readonly placesTaken?: () => string[];
  /** The writer of a pass. Each has its own, as each pass has. */
  readonly target: (of: { readonly ledger: Ledger; readonly tenantId: TenantId; readonly mappingId: MappingId; readonly prefix?: string }) => unknown;
  /** What happens around each request to it. */
  around: ((when: 'before' | 'after', asked: string) => void | Promise<void>) | undefined;
}
/** What is said next by something new or changed, and what was said over in the old account. */
export interface Words {
  readonly fresh: () => string;
  /** A number that nothing else has: of a file, of a letter, of an appointment. No two accounts give out the same. */
  readonly number: () => number;
  readonly replaced: Set<string>;
}
export const words = (): Words => {
  let [n, numbers] = [0, 0];
  return { fresh: () => `word${(n += 1)}x`, number: () => (numbers += 1), replaced: new Set() };
};
export interface KindOfData {
  readonly domain: DiscoveryDomain;
  readonly old: (say: Words) => OldAccount;
  readonly anew: (say: Words) => NewAccount;
}

const dirOf = (path: string): string => path.slice(0, Math.max(0, path.lastIndexOf('/')));
const nameOf = (path: string): string => path.slice(path.lastIndexOf('/') + 1);
const at = (dir: string, name: string): string => (dir === '' ? name : `${dir}/${name}`);
const DIRS = ['', 'work', 'work/plans', 'photos', 'Photos', 'garden'];
const NAMES = ['a.txt', 'b.txt', 'B.txt', 'c.txt', 'caf\u00e9.txt', 'cafe\u0301.txt'];

/** Files of an account whose provider gives each a number, or of one that has the path alone. */
export function oldFiles(say: Words, { numbered }: { readonly numbered: boolean }): OldAccount {
  const files = new Map<string, { path: string; text: string }>();
  const bin = new Map<string, { path: string; text: string }>();
  const [refuses, lies] = [new Set<string>(), new Set<string>()];
  const all = () => [...files.values()];
  const taken = (path: string): boolean => all().some((one) => one.path === path);
  const folders = (): string[] => [...new Set(['', ...all().flatMap(({ path }) => path.split('/').slice(0, -1).map((_, i, parts) => parts.slice(0, i + 1).join('/')))])];
  const acts: Record<string, Act> = {
    'puts a file there': (dice) => {
      const path = at(dice.one(DIRS)!, dice.one(NAMES)!);
      if (taken(path)) return undefined;
      const text = dice.chance(0.2) && files.size > 0 ? dice.one(all())!.text : say.fresh();
      files.set(`id:${say.number()}`, { path, text });
      return `${path} = ${text}`;
    },
    'writes on one': (dice) => {
      const one = dice.one(all());
      if (!one) return undefined;
      const before = one.text;
      one.text = say.fresh();
      say.replaced.add(before);
      return `${one.path}: ${before} to ${one.text}`;
    },
    'moves one, or gives it another name': (dice) => {
      const [one, path] = [dice.one(all()), at(dice.one(DIRS)!, dice.one(NAMES)!)];
      if (!one || taken(path)) return undefined;
      const before = one.path;
      one.path = path;
      return `${before} to ${path}`;
    },
    'has two change names': (dice) => {
      const [one, other] = [dice.one(all()), dice.one(all())];
      if (!one || !other || one === other) return undefined;
      [one.path, other.path] = [other.path, one.path];
      return `${one.path} and ${other.path}`;
    },
    'gives a folder another name': (dice) => {
      const [from, to] = [dice.one(folders().filter((one) => one !== '')), dice.one(DIRS.slice(1))!];
      if (from === undefined || from === to || to.startsWith(`${from}/`) || folders().includes(to)) return undefined;
      for (const one of all()) if (one.path.startsWith(`${from}/`)) one.path = to + one.path.slice(from.length);
      return `${from} to ${to}`;
    },
    'throws one away': (dice) => {
      const id = dice.one([...files.keys()]);
      if (id === undefined) return undefined;
      const one = files.get(id)!;
      bin.set(id, { ...one });
      files.delete(id);
      return `${one.path} (${one.text})`;
    },
    'takes one out of the bin': (dice) => {
      const id = dice.one([...bin.keys()]);
      if (id === undefined || taken(bin.get(id)!.path)) return undefined;
      files.set(id, bin.get(id)!);
      bin.delete(id);
      return files.get(id)!.path;
    },
    'empties the bin': () => (bin.size === 0 ? undefined : (bin.clear(), 'all of it')),
  };
  const source = {
    ...(numbered ? { refStaysWithFile: true } : {}),
    listFolders: async () => folders().map((path) => ({ path, name: nameOf(path) })),
    listSince: async (folder: FileFolder) => {
      if (refuses.has(folder.path)) throw new Error('503 not now');
      const here = [...files].filter(([, { path }]) => dirOf(path) === folder.path);
      return {
        items: (lies.has(folder.path) ? here.slice(0, Math.floor(here.length / 2)) : here).map(([id, { path, text }]) => ({
          item: { path, name: nameOf(path), isDirectory: false, size: text.length, contentHash: `h:${text}`, etag: `hash:h:${text}`, modifiedAt: '2026-11-01T00:00:00Z', sourceRef: numbered ? id : path },
        })),
        nextCursor: { value: 'c' },
      };
    },
    listKeys: async (folder: FileFolder) => all().filter(({ path }) => dirOf(path) === folder.path).map(({ path }) => path),
    listTrashedPaths: async () => ({ paths: [...bin.values()].map(({ path }) => path), unnameable: 0 }),
    fetch: async (item: RawFileItem['item']) => {
      const one = numbered ? files.get(item.sourceRef!) : all().find(({ path }) => path === item.path);
      if (!one) throw new Error('404 not there');
      return { item, content: new TextEncoder().encode(one.text) };
    },
  } as unknown as FileSource;
  return { live: () => all().map(({ text }) => text), acts, refuses, lies, collections: folders, source };
}

export function newFiles(say: Words, server: 'nextcloud' | 'content versions' | 'cirrux'): NewAccount {
  if (server === 'cirrux') return newFilesAtCirrux(say);
  const theirs = new Set<string>();
  const me: { -readonly [K in keyof NewAccount]: NewAccount[K] } = { around: undefined } as never;
  const books = { ledger: undefined as unknown as Ledger, tenantId: undefined as unknown as TenantId, mappingId: undefined as unknown as MappingId };
  const account = webdavFiles(books, { keepsAccents: 'in one way', ...(server === 'content versions' ? { versionOfContent: true } : {}), meanwhile: (when, asked) => me.around?.(when, asked) });
  const paths = (): string[] => Object.keys(account.holds());
  const text = (path: string): string => account.holds()[path]!;
  const writes = (path: string): string => {
    const word = say.fresh();
    theirs.add(word);
    account.has(path, word);
    return word;
  };
  /** Their own folders, by the numbers that they have. */
  const folders = new Map<string, string>();
  const makes = (dir: string): void => {
    account.makes(dir);
    folders.set(account.numberOf(dir)!, dir);
  };
  return Object.assign(me, {
    live: () => Object.values(account.holds()),
    ids: paths,
    theirs: () => [...theirs],
    places: account.folders,
    placesTaken: () => {
      const there = new Set(account.folders().map(account.numberOf));
      return [...folders].filter(([number]) => !there.has(number)).map(([, dir]) => dir);
    },
    target: (of: { readonly ledger: Ledger; readonly tenantId: TenantId; readonly mappingId: MappingId; readonly prefix?: string }) => Object.assign(account.target(), { ledger: of.ledger, tenantId: of.tenantId, mappingId: of.mappingId }),
    acts: {
      'writes on one': (dice) => {
        const path = dice.one(paths());
        if (path === undefined) return undefined;
        const before = text(path);
        theirs.delete(before);
        say.replaced.add(before);
        return `${path}: ${before} to ${writes(path)}`;
      },
      'puts one of their own there': (dice) => {
        const dir = dice.one(account.folders()) ?? '';
        const path = at(dir, dice.chance(0.5) ? dice.one(NAMES)!.normalize('NFC') : `own ${say.fresh()}.txt`);
        return paths().includes(path) ? undefined : `${path} = ${writes(path)}`;
      },
      'gives one another name': (dice) => {
        const [from, to] = [dice.one(paths()), dice.one(paths().map((path) => at(dirOf(path), `their ${nameOf(path)}`)))];
        if (from === undefined || to === undefined || paths().includes(to)) return undefined;
        const word = text(from);
        account.loses(from);
        account.has(to, word);
        // Whoever gave it a name has it there on purpose.
        theirs.add(word);
        return `${from} to ${to}`;
      },
      'throws one away': (dice) => {
        const path = dice.one(paths());
        if (path === undefined) return undefined;
        const word = text(path);
        theirs.delete(word);
        account.loses(path);
        return `${path} (${word})`;
      },
      'makes a folder': (dice) => {
        const dir = at(dice.one(['', ...account.folders()])!, `own ${say.fresh()}`);
        makes(dir);
        return dir;
      },
      'throws a folder away, and makes one of that name': (dice) => {
        const dir = dice.one(account.folders());
        if (dir === undefined) return undefined;
        const goes = (path: string): boolean => path === dir || path.startsWith(`${dir}/`);
        for (const path of paths().filter(goes)) theirs.delete(text(path));
        for (const [number, its] of folders) if (goes(its)) folders.delete(number);
        account.throwsAway(dir);
        makes(dir);
        return dir;
      },
    } satisfies Record<string, Act>,
  });
}

function newFilesAtCirrux(say: Words): NewAccount {
  const theirs = new Set<string>();
  const account = cirruxDrive();
  const me: { -readonly [K in keyof NewAccount]: NewAccount[K] } = { around: undefined } as never;
  const { fake } = account;
  const files = () => [...fake.files.values()].filter(({ trashed }) => !trashed);
  const text = (bytesOf: Uint8Array): string => new TextDecoder().decode(bytesOf);
  const own = (): string => {
    const word = say.fresh();
    theirs.add(word);
    return word;
  };
  account.around = (when, asked) => me.around?.(when, asked);
  return Object.assign(me, {
    live: () => files().map((one) => text(one.bytes)),
    ids: () => files().map(({ uuid }) => uuid),
    theirs: () => [...theirs],
    places: () => [...fake.folders.values()].filter(({ trashed }) => !trashed).map(({ uuid }) => uuid),
    target: () => account.target(),
    acts: {
      'writes on one': (dice) => {
        const one = dice.one(files());
        if (!one) return undefined;
        const before = text(one.bytes);
        theirs.delete(before);
        say.replaced.add(before);
        const word = own();
        fake.editInCirrux(one.uuid, new TextEncoder().encode(word));
        return `${one.name}: ${before} to ${word}`;
      },
      'puts one of their own there': (dice) => {
        const folder = dice.one([...fake.folders.values()].filter(({ trashed }) => !trashed));
        const word = own();
        fake.addFile(`own ${word}.txt`, new TextEncoder().encode(word), folder?.uuid);
        return word;
      },
      'throws one away': (dice) => {
        const one = dice.one(files());
        if (!one) return undefined;
        one.trashed = true;
        theirs.delete(text(one.bytes));
        return `${one.name} (${text(one.bytes)})`;
      },
      'gives one another name': (dice) => {
        const one = dice.one(files());
        if (!one) return undefined;
        one.name = `their ${say.fresh()}.txt`;
        return one.name;
      },
    } satisfies Record<string, Act>,
  });
}

const SCAN = '<scan@printer.example>';

/** Mail at an IMAP server, with a folder of drafts and a bin. */
export function oldMail(say: Words): OldAccount {
  const imap = new Imap();
  for (const path of ['INBOX', 'Work', 'Trash'] as const) imap.folder(path);
  imap.folder('Sent', 'sent');
  imap.folder('Drafts', 'drafts');
  const [refuses, lies] = [new Set<string>(), new Set<string>()];
  const binFirst = (): string[] => [...imap.boxes.keys()];
  const own = (): string[] => binFirst().filter((path) => path !== 'Trash' && path !== 'Drafts');
  const letters = (paths: readonly string[] = own()): string[] => paths.flatMap((path) => imap.handles(path));
  const textOf = (handle: string): string => {
    const cut = handle.lastIndexOf(':');
    return imap.folder(handle.slice(0, cut)).list.find(({ uid }) => uid === Number(handle.slice(cut + 1)))!.text;
  };
  let sent = Date.UTC(2026, 10, 1) / 1000;
  const acts: Record<string, Act> = {
    'gets a letter': (dice) => {
      const text = say.fresh();
      const scan = dice.chance(0.25);
      const handle = imap.put(dice.one(own())!, scan ? SCAN : `<${say.number()}@mail.example>`, text, [], undefined, (sent += 61));
      return `${handle}${scan ? ', a scan,' : ''} = ${text}`;
    },
    'writes to themselves': () => {
      const [text, id] = [say.fresh(), `<self${say.number()}@mail.example>`];
      sent += 61;
      imap.put('INBOX', id, text, [], undefined, sent);
      return `${imap.put('Sent', id, text, ['$seen'], undefined, sent)} = ${text}`;
    },
    'files one elsewhere': (dice) => {
      const [handle, to] = [dice.one(letters()), dice.one(own())!];
      return handle === undefined || handle.startsWith(`${to}:`) ? undefined : `${handle} to ${imap.move(handle, to)}`;
    },
    'throws one away': (dice) => {
      const handle = dice.one(letters());
      if (handle === undefined) return undefined;
      const text = textOf(handle);
      return `${handle} (${text}) to ${imap.move(handle, 'Trash')}`;
    },
    'takes one out of the bin': (dice) => {
      const handle = dice.one(imap.handles('Trash'));
      return handle === undefined ? undefined : `${handle} to ${imap.move(handle, dice.one(own())!)}`;
    },
    'empties the bin': () => {
      const all = imap.handles('Trash');
      for (const handle of all) imap.drop(handle);
      return all.length === 0 ? undefined : 'all of it';
    },
    'reads one': (dice) => {
      const handle = dice.one(letters());
      if (handle === undefined) return undefined;
      imap.mark(handle, ['$seen'] as MailKeyword[]);
      return handle;
    },
    'writes a draft': () => {
      const text = say.fresh();
      return `${imap.put('Drafts', `<draft${say.number()}@mail.example>`, text, ['$draft'], undefined, 'not said')} = ${text}`;
    },
    'writes on a draft, or sends it': (dice) => {
      const handle = dice.one(imap.handles('Drafts'));
      if (handle === undefined) return undefined;
      const [before, text, sends] = [textOf(handle), say.fresh(), dice.chance(0.5)];
      const id = imap.folder('Drafts').list.find(({ text: its }) => its === before)!.id;
      imap.drop(handle);
      say.replaced.add(before);
      const now = sends ? imap.put('Sent', id, text, ['$seen'], undefined, (sent += 61)) : imap.put('Drafts', id, text, ['$draft'], undefined, 'not said');
      return `${handle} (${before}) to ${now} = ${text}`;
    },
    'gives a folder another name': (dice) => {
      const from = dice.one(own().filter((path) => path !== 'INBOX' && path !== 'Sent'));
      const to = dice.one(['Work', 'work', 'Projects', 'Work/Old'])!;
      if (from === undefined || imap.boxes.has(to)) return undefined;
      imap.boxes.set(to, { ...imap.boxes.get(from)!, validity: imap.boxes.get(from)!.validity + 1 });
      imap.boxes.delete(from);
      return `${from} to ${to}`;
    },
    'has a server that numbers a folder again': (dice) => {
      const path = dice.one(own())!;
      imap.numberAgain(path);
      return path;
    },
  };
  const list = imap.listSince.bind(imap);
  imap.listSince = async (folder, cursor) => {
    if (refuses.has(folder.path)) throw new Error('NO not now');
    const answer = await list(folder, cursor);
    return lies.has(folder.path) ? { ...answer, items: answer.items.slice(0, Math.floor(answer.items.length / 2)) } : answer;
  };
  return { live: () => letters([...own(), 'Drafts']).map(textOf), acts, refuses, lies, collections: () => [...own(), 'Drafts'], source: imap };
}

let logins = 0;
/** And a new account that speaks JMAP. Its server is what `fetch` reaches: the caller puts it there (`serves`). */
export function newMail(say: Words, serves: (fetch: typeof globalThis.fetch) => void): NewAccount {
  const theirs = new Set<string>();
  const me: { -readonly [K in keyof NewAccount]: NewAccount[K] } = { around: undefined } as never;
  const username = `life${(logins += 1)}@example.com`;
  let on = false;
  const server = mailAccountOverJmap({
    login: username,
    // It is called once before the server acts and once after it, for each request.
    onTheWay: async (method) => {
      on = !on;
      await me.around?.(on ? 'before' : 'after', method ?? '');
    },
  });
  serves(server.fetch);
  const live = () => server.letters().filter(({ mailboxes }) => mailboxes.some((one) => one !== 'trash'));
  const folders = new Set<string>();
  let sent = Date.UTC(2026, 9, 1) / 1000;
  return Object.assign(me, {
    live: () => live().map(({ text }) => text),
    ids: () => live().map(({ id }) => id),
    firstId: (id: string) => id.replace(/(?:-again)+$/, ''),
    theirs: () => [...theirs],
    places: server.folders,
    placesTaken: () => [...folders].filter((id) => !server.folders().includes(id)),
    target: () => new JmapTargetWriter({ baseUrl: 'https://mail.example.com', username, password: 'pw' }),
    acts: {
      'gets a letter of its own': (dice) => {
        const text = say.fresh();
        theirs.add(text);
        const id = dice.chance(0.3) ? SCAN : `<own${say.number()}@other.example>`;
        return `${server.putLetter(bytes({ id, text, sent: (sent += 61) }), dice.one(['inbox', 'junk', ...server.folders().filter((one) => one !== 'trash')])!)} = ${text}`;
      },
      'files one elsewhere': (dice) => {
        const [one, to] = [dice.one(live()), dice.one(server.folders().filter((box) => box !== 'trash'))!];
        if (!one) return undefined;
        server.file(one.id, to);
        return `${one.id} (${one.text}) to ${to}`;
      },
      'throws one away': (dice) => {
        const one = dice.one(live());
        if (!one) return undefined;
        server.file(one.id, 'trash');
        theirs.delete(one.text);
        return `${one.id} (${one.text})`;
      },
      'takes one out of the bin': (dice) => {
        const one = dice.one(server.letters().filter(({ mailboxes }) => mailboxes.every((box) => box === 'trash')));
        if (!one) return undefined;
        server.file(one.id, 'inbox');
        return `${one.id} (${one.text})`;
      },
      'has a bin that empties itself': () => {
        const all = server.letters().filter(({ mailboxes }) => mailboxes.every((box) => box === 'trash'));
        for (const { id } of all) server.destroy(id);
        return all.length === 0 ? undefined : `${all.length} letters`;
      },
      'makes a folder': () => {
        const id = server.folder(`own ${say.fresh()}`);
        folders.add(id);
        return id;
      },
      'gives a folder another name': (dice) => {
        const id = dice.one(server.folders().filter((one) => /^M\d+$/.test(one)));
        if (id === undefined) return undefined;
        const name = `own ${say.fresh()}`;
        server.rename(id, name);
        folders.add(id);
        return `${id} is ${name} now`;
      },
      // Their mail program sends it as it is, and it keeps its id (RFC 8621 §7.5).
      'sends a draft that came over': (dice) => {
        const one = dice.one(live().filter(({ keywords }) => keywords.includes('$draft')));
        if (!one) return undefined;
        server.file(one.id, 'sent');
        server.mark(one.id, '$seen');
        theirs.add(one.text);
        return `${one.id} (${one.text})`;
      },
      'has a server that ties two conversations together': (dice) => {
        const one = dice.one(live());
        return one && `${one.id} (${one.text}) is ${server.renumber(one.id)} now`;
      },
    } satisfies Record<string, Act>,
  });
}

const UID = /^UID:(.*?)\r?$/m;
const WORD = /word\d+x/;
/** Calendars, or address books: several of them, in which one item can lie more than once. */
export function oldEvents(say: Words): OldAccount {
  const server = new GoogleLikeCalDav();
  const names = ['mine', 'team', 'club'];
  const paths = new Map(names.map((name) => [name, server.addCalendar(name, name)]));
  const held = new Map<string, { calendar: string; uid: string; word: string }>();
  const [refuses, lies] = [new Set<string>(), new Set<string>()];
  const source = new CalDAVSource({ url: FAKE_CALDAV_URL, username: 'owner@example.com', password: 'app-password', component: 'VEVENT' }, { httpClient: server.client });
  (source as unknown as { calendarHomeSet: string }).calendarHomeSet = FAKE_HOME;
  return { ...collectionsOf(say, held, names, {
    put: (calendar, uid, word) => void server.add(paths.get(calendar)!, uid, word),
    change: (calendar, uid, word) => server.change(paths.get(calendar)!, uid, word),
    remove: (calendar, uid) => void server.remove(paths.get(calendar)!, uid),
  }), refuses, lies, collections: () => [...paths.values()], source: sometimesSilent(source, refuses, lies) };
}
export function oldContacts(say: Words): OldAccount {
  const server = new OldBooks(true);
  const held = new Map<string, { calendar: string; uid: string; word: string }>();
  const [refuses, lies] = [new Set<string>(), new Set<string>()];
  const source = new CarddavSource({ url: DAV_ACCOUNT_URL, username: 'noor', password: 'app-password' }, { httpClient: server });
  (source as unknown as { addressBookHomeSet: string }).addressBookHomeSet = `${new URL(DAV_ACCOUNT_URL).pathname}/addressbooks/users/noor/`;
  type Book = (typeof BOOKS)[number];
  return { ...collectionsOf(say, held, BOOKS, {
    put: (book, uid, word) => server.put(book as Book, uid, word),
    change: (book, uid, word) => server.put(book as Book, uid, word),
    remove: (book, uid) => server.remove(book as Book, uid),
  }), refuses, lies, collections: () => BOOKS.map((book) => server.pathOf(book)), source: sometimesSilent(source, refuses, lies) };
}

function sometimesSilent<Source extends object>(source: Source, refuses: ReadonlySet<string>, lies: ReadonlySet<string>): Source {
  const real = source as { listSince: (folder: { path: string }, ...more: unknown[]) => Promise<{ items: unknown[] }> };
  const list = real.listSince.bind(source);
  real.listSince = async (folder, ...more) => {
    if (refuses.has(folder.path)) throw new Error('503 not now');
    const answer = await list(folder, ...more);
    return lies.has(folder.path) ? { ...answer, items: answer.items.slice(0, Math.floor(answer.items.length / 2)) } : answer;
  };
  return source;
}

function collectionsOf(
  say: Words,
  held: Map<string, { calendar: string; uid: string; word: string }>,
  names: readonly string[],
  server: { put: (name: string, uid: string, word: string) => void; change: (name: string, uid: string, word: string) => void; remove: (name: string, uid: string) => void },
): Pick<OldAccount, 'live' | 'acts'> {
  const keyOf = (calendar: string, uid: string): string => `${calendar} ${uid}`;
  const thrownAway = new Map<string, string>();
  const put = (calendar: string, uid: string, word: string): void => {
    // Put back with something else in it, it is a later version of what was there.
    const before = thrownAway.get(keyOf(calendar, uid));
    if (before !== undefined && before !== word) say.replaced.add(before);
    held.set(keyOf(calendar, uid), { calendar, uid, word });
    server.put(calendar, uid, word);
  };
  const takeOut = ({ calendar, uid, word }: { calendar: string; uid: string; word: string }): void => {
    held.delete(keyOf(calendar, uid));
    thrownAway.set(keyOf(calendar, uid), word);
    server.remove(calendar, uid);
  };
  return {
    live: () => [...held.values()].map(({ word }) => word),
    acts: {
      'puts one there': (dice) => {
        const [calendar, uid, word] = [dice.one(names)!, `uid-${say.number()}`, say.fresh()];
        put(calendar, uid, word);
        return `${calendar} ${uid} = ${word}`;
      },
      'has one in a second one as well': (dice) => {
        const [one, to] = [dice.one([...held.values()]), dice.one(names)!];
        if (!one || held.has(keyOf(to, one.uid))) return undefined;
        put(to, one.uid, one.word);
        return `${one.calendar} ${one.uid} in ${to}`;
      },
      'changes one': (dice) => {
        const one = dice.one([...held.values()]);
        if (!one) return undefined;
        const [before, word] = [one.word, say.fresh()];
        one.word = word;
        server.change(one.calendar, one.uid, word);
        say.replaced.add(before);
        return `${one.calendar} ${one.uid}: ${before} to ${word}`;
      },
      'puts one in another': (dice) => {
        const [one, to] = [dice.one([...held.values()]), dice.one(names)!];
        if (!one || held.has(keyOf(to, one.uid))) return undefined;
        takeOut(one);
        put(to, one.uid, one.word);
        return `${one.calendar} ${one.uid} to ${to}`;
      },
      'throws one away': (dice) => {
        const one = dice.one([...held.values()]);
        if (!one) return undefined;
        takeOut(one);
        return `${one.calendar} ${one.uid} (${one.word})`;
      },
    },
  };
}

/** Calendars or address books at a Nextcloud. */
export function newAtNextcloud(say: Words, kind: 'calendar' | 'contact'): NewAccount {
  const theirs = new Set<string>();
  const account = new DavAccount();
  const own = kind === 'calendar' ? '/calendars/noor/personal/' : '/addressbooks/users/noor/contacts/';
  account.has(own, kind === 'calendar' ? 'Persoonlijk' : 'Contacten', kind === 'calendar' ? ['VEVENT', 'VTODO'] : []);
  const me: { -readonly [K in keyof NewAccount]: NewAccount[K] } = { around: undefined } as never;
  account.meanwhile = (when, asked) => me.around?.(when, asked);
  const held = () => [...account.collections].filter(([, { binned }]) => !binned).flatMap(([, { objects }]) => [...objects].map(([path, { data }]) => ({ path, data, word: WORD.exec(data)![0] })));
  const ext = kind === 'calendar' ? 'ics' : 'vcf';
  const made = (uid: string, word: string): string =>
    (kind === 'calendar'
      ? ['BEGIN:VCALENDAR', 'VERSION:2.0', 'BEGIN:VEVENT', `UID:${uid}`, 'DTSTART:20270101T100000Z', `SUMMARY:${word}`, 'END:VEVENT', 'END:VCALENDAR']
      : ['BEGIN:VCARD', 'VERSION:3.0', `UID:${uid}`, `FN:${word}`, 'END:VCARD']).join('\r\n');
  const mine = (): string => {
    const word = say.fresh();
    theirs.add(word);
    return word;
  };
  const config = { url: DAV_ACCOUNT_URL, username: 'noor', password: 'app-password' };
  return Object.assign(me, {
    live: () => held().map(({ word }) => word),
    ids: () => held().map(({ path }) => path),
    theirs: () => [...theirs],
    places: () => [...account.collections].filter(([, { binned }]) => !binned).map(([path]) => path),
    target: ({ ledger, tenantId, mappingId }: { readonly ledger: Ledger; readonly tenantId: TenantId; readonly mappingId: MappingId }) => {
      const over = { ledger, tenantId, mappingId, httpClient: account };
      return kind === 'calendar' ? new CalDAVTargetWriter(config, { ...over, domain: 'calendar' }) : new CardDAVTargetWriter(config, over);
    },
    acts: {
      'puts one of their own there': (dice) => {
        const at_ = dice.one([...account.collections].filter(([, { binned }]) => !binned).map(([path]) => path))!;
        const word = mine();
        account.writes(`${at_}own-${word}.${ext}`, made(`own-${word}`, word));
        return `${at_}own-${word}`;
      },
      'writes on one': (dice) => {
        const one = dice.one(held());
        if (!one) return undefined;
        const word = mine();
        theirs.delete(one.word);
        say.replaced.add(one.word);
        account.writes(one.path, one.data.replace(one.word, word));
        return `${one.path} (${UID.exec(one.data)![1]}): ${one.word} to ${word}`;
      },
      'throws one away': (dice) => {
        const one = dice.one(held());
        if (!one) return undefined;
        account.writes(one.path);
        theirs.delete(one.word);
        return `${one.path} (${one.word})`;
      },
    } satisfies Record<string, Act>,
  });
}

/** Every kind, by what it is. Mail needs its server to be what `fetch` reaches. */
export const KINDS_OF_DATA = (serves: (fetch: typeof globalThis.fetch) => void): ReadonlyArray<readonly [string, KindOfData]> => [
  ['files with a number, to a Nextcloud', { domain: 'file', old: (say) => oldFiles(say, { numbered: true }), anew: (say) => newFiles(say, 'nextcloud') }],
  ['files with a path alone, to a server whose version is of the content', { domain: 'file', old: (say) => oldFiles(say, { numbered: false }), anew: (say) => newFiles(say, 'content versions') }],
  ['files with a number, to Cirrux', { domain: 'file', old: (say) => oldFiles(say, { numbered: true }), anew: (say) => newFiles(say, 'cirrux') }],
  ['mail from IMAP to JMAP', { domain: 'email', old: oldMail, anew: (say) => newMail(say, serves) }],
  ['calendars', { domain: 'calendar', old: oldEvents, anew: (say) => newAtNextcloud(say, 'calendar') }],
  ['address books', { domain: 'contact', old: oldContacts, anew: (say) => newAtNextcloud(say, 'contact') }],
];
