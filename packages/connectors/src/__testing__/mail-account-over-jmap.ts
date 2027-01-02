// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A MAIL ACCOUNT OVER JMAP, FOR TESTS (0092 T38). It says what changed (`Email/changes`, RFC 8620 §5.2), a few at a time as a
 * server may. It takes another copy of a message without a word, as a real Stalwart does, and its search by header finds
 * nothing and says so with an empty list, as Stalwart's does out of the box. And it gives a header as it stands in the letter, a space
 * before the colon included. Of the other lines it gives the date.
 */

interface Kept {
  id: string;
  readonly messageId: string;
  mailboxIds: Record<string, true>;
  keywords: Record<string, true>;
  blobId: string;
  receivedAt: number;
}

interface Folder {
  readonly id: string;
  name: string;
  readonly parentId: string | null;
  readonly role: string | null;
}
/** The folders it has from the start, each by its role, which is its id as well. A program can make others. */
const FOLDERS = ['inbox', 'sent', 'trash', 'junk'];

/** A refusal of the method itself, or of the whole request. */
export type Refusal = { readonly refused: string } | { readonly status: number };

export interface MailAccountOverJmap {
  /** Somebody else puts a message there, one without a date. Gives the server's id for it. */
  readonly put: (messageId: string, ...mailboxes: string[]) => string;
  readonly destroy: (id: string) => void;
  /** Its owner files a message elsewhere, in one or in several. */
  readonly file: (id: string, ...mailboxes: string[]) => void;
  /** Somebody gives a message these keywords, and takes off every other. */
  readonly mark: (id: string, ...keywords: string[]) => void;
  /** A folder that somebody made, and the ids of all there are. */
  readonly folder: (name: string, parentId?: string) => string;
  readonly folders: () => string[];
  /** Its owner gives a folder another name. */
  readonly rename: (id: string, name: string) => void;
  /** A message gets another id, as a real Stalwart gives one when two conversations turn out to be one. */
  readonly renumber: (id: string) => string;
  /** Somebody else puts this very letter there. Gives the server's id for it. */
  readonly putLetter: (letter: Uint8Array, ...mailboxes: string[]) => string;
  /** Every letter it has: its id, where it is, what is on it, and what it says under its header. */
  readonly letters: () => ReadonlyArray<{ readonly id: string; readonly mailboxes: readonly string[]; readonly keywords: readonly string[]; readonly text: string }>;
  /** The Message-IDs it holds, of one mailbox or of all, in the order of the alphabet. */
  readonly holds: (mailbox?: string) => string[];
  /** The ids of the messages with this Message-ID that somebody has read. */
  readonly read: (messageId: string) => string[];
  /** The server spoils the bytes of a message. */
  readonly spoil: (id: string) => void;
  /** When a message that somebody else put there had arrived. Without this: now. */
  readonly arrived: (id: string, at: string) => void;
  /** How often it was asked for this method, and what it was asked. */
  readonly times: (method: string) => number;
  readonly asked: (method: string) => ReadonlyArray<Record<string, unknown>>;
  /** What a program that talks to it gets for `fetch`. */
  readonly fetch: typeof fetch;
}

export function mailAccountOverJmap(how: {
  /** The name one signs in with there. */
  readonly login: string;
  /** A refusal instead of an answer, by the method, the how manieth time it is asked, and what is asked. */
  readonly refuses?: (method: string, times: number, args: Record<string, unknown>) => Refusal | undefined;
  /** How long a request is on its way, and its answer on the way back. */
  readonly onTheWay?: (method?: string) => Promise<unknown>;
  /** Its search by header finds what it has. */
  readonly findsByHeader?: boolean;
  /** It keeps one message for each Message-ID, and says so to a second one (RFC 8621 §4.8). */
  readonly onePerMessageId?: 'and names it' | 'and does not say which';
  /** It takes no keyword that is not its own. */
  readonly takesNoKeywords?: boolean;
  /** It has no folder with the role of a bin. */
  readonly hasNoBin?: boolean;
  /** And it has one with the role of drafts. */
  readonly hasDrafts?: boolean;
  /** How many more messages it says it holds than it has here, for an account that is too large to list. */
  readonly holdsBesides?: number;
  /** In how many of its folders each of those is. Without this: in one. */
  readonly inFolders?: number;
}): MailAccountOverJmap {
  const kept: Kept[] = [];
  const folders: Folder[] = [...FOLDERS.filter((role) => role !== 'trash' || !how.hasNoBin), ...(how.hasDrafts ? ['drafts'] : [])].map((role) => ({ id: role, name: role, parentId: null, role }));
  let foldersMade = 0;
  const folder = (name: string, parentId: string | null = null): string => {
    const id = `M${++foldersMade}`;
    folders.push({ id, name, parentId, role: null });
    return id;
  };
  const log: Array<{ readonly created?: string; readonly destroyed?: string }> = [];
  /** How often something was changed on a message that stays. Not in what `Email/changes` says. */
  let changed = 0;
  /** The state of the account's messages as a whole: another one after each change of any (RFC 8620 §5.1). */
  const state = (): string => `s${log.length}${changed === 0 ? '' : `-${changed}`}`;
  const asked: Array<{ readonly method: string; readonly args: Record<string, unknown> }> = [];
  const blobs = new Map<string, Uint8Array>();
  const onTheWay = how.onTheWay ?? ((_method?: string) => Promise.resolve());

  const keep = (bytes: Uint8Array): string => {
    const blobId = `b${blobs.size + 1}`;
    blobs.set(blobId, bytes);
    return blobId;
  };
  const create = (messageId: string, mailboxes: string[], keywords: Record<string, true>, blobId: string, receivedAt = Date.now()): string => {
    const id = `E${log.length + 1}`;
    kept.push({ id, messageId, mailboxIds: Object.fromEntries(mailboxes.map((box) => [box, true])) as Record<string, true>, keywords, blobId, receivedAt });
    log.push({ created: id });
    return id;
  };
  const destroy = (id: string): void => {
    kept.splice(kept.findIndex((one) => one.id === id), 1);
    log.push({ destroyed: id });
  };
  const dateLineOf = ({ blobId }: Kept): Array<{ name: string; value: string }> => {
    const value = /^Date:(.*)$/im.exec(new TextDecoder().decode(blobs.get(blobId)).split('\r\n\r\n')[0]!)?.[1];
    return value === undefined ? [] : [{ name: 'Date', value }];
  };
  /** What one patch says (RFC 8620 §5.3): `mailboxIds/<id>` and `keywords/<name>`, set or taken off. */
  const patch = (one: Kept, changes: Record<string, true | null>): void => {
    changed += 1;
    for (const [path, value] of Object.entries(changes)) {
      const [what, name] = path.split('/') as ['mailboxIds' | 'keywords', string];
      if (value === null) delete one[what][name];
      else one[what][name] = true;
    }
  };

  const answer = (method: string, args: Record<string, unknown>): unknown => {
    switch (method) {
      case 'Mailbox/get':
        return { list: folders.map((one, n) => ({ ...one, totalEmails: (n < (how.inFolders ?? 1) ? (how.holdsBesides ?? 0) : 0) + kept.filter(({ mailboxIds }) => mailboxIds[one.id]).length })) };
      case 'Mailbox/set': {
        const created = Object.entries((args.create ?? {}) as Record<string, { name: string; parentId: string | null }>).map(([key, { name, parentId }]) => [key, { id: folder(name, parentId) }]);
        const destroyed: string[] = [];
        const notDestroyed: Record<string, { type: string }> = {};
        for (const id of (args.destroy ?? []) as string[]) {
          const inIt = kept.filter(({ mailboxIds }) => mailboxIds[id]);
          const why = !folders.some((one) => one.id === id) ? 'notFound' : folders.some(({ parentId }) => parentId === id) ? 'mailboxHasChild' : inIt.length > 0 && args.onDestroyRemoveEmails !== true ? 'mailboxHasEmail' : undefined;
          if (why !== undefined) notDestroyed[id] = { type: why };
          else {
            for (const one of inIt) destroy(one.id);
            folders.splice(folders.findIndex((one) => one.id === id), 1);
            destroyed.push(id);
          }
        }
        return { created: Object.fromEntries(created), destroyed, notDestroyed };
      }
      case 'Email/query': {
        const { header, hasKeyword, inMailbox, minSize = 0, maxSize = Infinity, after, before } = (args.filter ?? {}) as {
          header?: readonly [string, string];
          hasKeyword?: string;
          inMailbox?: string;
          minSize?: number;
          maxSize?: number;
          after?: string;
          before?: string;
        };
        const [from0, to0] = [after === undefined ? -Infinity : Date.parse(after), before === undefined ? Infinity : Date.parse(before)];
        const found = kept.filter((one) => {
          const size = blobs.get(one.blobId)!.byteLength;
          if (inMailbox !== undefined && !one.mailboxIds[inMailbox]) return false;
          if (hasKeyword !== undefined && !one.keywords[hasKeyword]) return false;
          return size >= minSize && size < maxSize && one.receivedAt >= from0 && one.receivedAt < to0;
        });
        const from = Number(args.position ?? 0);
        const ids = found.filter((one) => header === undefined || (how.findsByHeader && one.messageId.includes(header[1]))).map((one) => one.id);
        return { ids: ids.slice(from, from + Number(args.limit ?? 100)), ...(args.calculateTotal ? { total: ids.length + (how.holdsBesides ?? 0) } : {}) };
      }
      case 'Email/get': {
        const wanted = new Set(args.ids as string[]);
        return {
          state: state(),
          notFound: [...wanted].filter((id) => !kept.some((one) => one.id === id)),
          list: kept
            .filter((one) => wanted.has(one.id))
            .map((one) => ({
              id: one.id,
              blobId: one.blobId,
              mailboxIds: { ...one.mailboxIds },
              ...((args.properties as string[] | undefined)?.includes('keywords') ? { keywords: { ...one.keywords } } : {}),
              headers: [{ name: 'Message-ID ', value: one.messageId }, ...dateLineOf(one)],
              size: blobs.get(one.blobId)!.byteLength,
            })),
        };
      }
      case 'Email/changes': {
        const from = Number.parseInt(String(args.sinceState).slice(1), 10);
        const some = log.slice(from, from + 3);
        return {
          oldState: args.sinceState,
          newState: `s${from + some.length}`,
          hasMoreChanges: from + some.length < log.length,
          created: some.flatMap((one) => one.created ?? []),
          updated: [],
          destroyed: some.flatMap((one) => one.destroyed ?? []),
        };
      }
      case 'Email/import': {
        const { blobId, mailboxIds, keywords, receivedAt } = (
          args.emails as Record<string, { blobId: string; mailboxIds: Record<string, true>; keywords?: Record<string, true>; receivedAt: string }>
        )['0']!;
        const messageId = /^Message-ID:\s*(\S+)/im.exec(new TextDecoder().decode(blobs.get(blobId)))![1]!;
        const before = kept.find((one) => one.messageId === messageId);
        if (how.onePerMessageId && before) return { notCreated: { '0': { type: 'alreadyExists', ...(how.onePerMessageId === 'and names it' ? { existingId: before.id } : {}) } } };
        return { created: { '0': { id: create(messageId, Object.keys(mailboxIds), { ...keywords }, blobId, Date.parse(receivedAt)) } } };
      }
      case 'Email/set': {
        // An id that is nobody's is not found, whoever had it before.
        const updated: Record<string, null> = {};
        const notUpdated: Record<string, { type: string }> = {};
        for (const [id, changes] of Object.entries((args.update ?? {}) as Record<string, Record<string, true | null>>)) {
          const one = kept.find((message) => message.id === id);
          // All of it or nothing (RFC 8620 §5.3).
          if (one && how.takesNoKeywords && Object.keys(changes).some((path) => path.startsWith('keywords/'))) {
            notUpdated[id] = { type: 'invalidProperties' };
            continue;
          }
          if (one) patch(one, changes);
          if (one) updated[id] = null;
          else notUpdated[id] = { type: 'notFound' };
        }
        const notDestroyed: Record<string, { type: string }> = {};
        for (const id of (args.destroy ?? []) as string[]) {
          if (kept.some((message) => message.id === id)) destroy(id);
          else notDestroyed[id] = { type: 'notFound' };
        }
        return { updated, notUpdated, notDestroyed };
      }
      default:
        return {};
    }
  };

  const says = (body: unknown, status = 200): Response =>
    ({ ok: status < 300, status, json: async () => body, text: async () => JSON.stringify(body), headers: new Map() }) as unknown as Response;
  const server = async (url: unknown, init?: RequestInit): Promise<Response> => {
    if (String(url).includes('.well-known/jmap')) {
      return says({
        accounts: { a1: { name: how.login } },
        primaryAccounts: { 'urn:ietf:params:jmap:mail': 'a1' },
        apiUrl: 'https://mail.example.com/jmap',
      });
    }
    if (String(url).includes('/upload/')) {
      const bytes = new Uint8Array(await (init?.body as Blob).arrayBuffer());
      return says({ blobId: keep(bytes) });
    }
    if (String(url).includes('/download/')) {
      const bytes = blobs.get(decodeURIComponent(String(url).split('/').pop()!))!;
      return { ...says({}), arrayBuffer: async () => bytes.slice().buffer } as unknown as Response;
    }
    const [method, args] = (JSON.parse(String(init?.body)) as { methodCalls: Array<[string, Record<string, unknown>, string]> }).methodCalls[0]!;
    asked.push({ method, args });
    const refusal = how.refuses?.(method, asked.filter((one) => one.method === method).length, args);
    if (refusal && 'status' in refusal) return says({}, refusal.status);
    if (refusal) return says({ methodResponses: [['error', { type: refusal.refused }, 'c1']] });
    // Held to what was read, it does nothing once anything is otherwise (RFC 8620 §5.3).
    if (args.ifInState !== undefined && args.ifInState !== state()) return says({ methodResponses: [['error', { type: 'stateMismatch' }, 'c1']] });
    return says({ methodResponses: [[method, answer(method, args), 'c1']] });
  };

  return {
    put: (messageId, ...mailboxes) => create(messageId, mailboxes, {}, keep(new TextEncoder().encode(`Message-ID: ${messageId}\r\n\r\n`))),
    putLetter: (letter, ...mailboxes) => create(/^Message-ID:\s*(\S+)/im.exec(new TextDecoder().decode(letter))![1]!, mailboxes, {}, keep(letter)),
    letters: () =>
      kept.map(({ id, mailboxIds, keywords, blobId }) => ({
        id, mailboxes: Object.keys(mailboxIds), keywords: Object.keys(keywords), text: new TextDecoder().decode(blobs.get(blobId)).split('\r\n\r\n').slice(1).join('\r\n\r\n'),
      })),
    destroy,
    file: (id, ...mailboxes) => {
      changed += 1;
      kept.find((one) => one.id === id)!.mailboxIds = Object.fromEntries(mailboxes.map((box) => [box, true])) as Record<string, true>;
    },
    mark: (id, ...keywords) => {
      changed += 1;
      kept.find((one) => one.id === id)!.keywords = Object.fromEntries(keywords.map((keyword) => [keyword, true])) as Record<string, true>;
    },
    folder,
    folders: () => folders.map(({ id }) => id),
    rename: (id, name) => {
      folders.find((one) => one.id === id)!.name = name;
    },
    renumber: (id) => {
      const now = `${id}-again`;
      kept.find((one) => one.id === id)!.id = now;
      log.push({ destroyed: id, created: now });
      return now;
    },
    holds: (mailbox) => kept.filter(({ mailboxIds }) => mailbox === undefined || mailboxIds[mailbox]).map(({ messageId }) => messageId).sort(),
    read: (messageId) => kept.filter((one) => one.messageId === messageId && one.keywords['$seen']).map(({ id }) => id),
    spoil: (id) => {
      const one = kept.find((message) => message.id === id)!;
      one.blobId = keep(blobs.get(one.blobId)!.slice(0, -4));
    },
    arrived: (id, at) => {
      kept.find((one) => one.id === id)!.receivedAt = Date.parse(at);
    },
    times: (method) => asked.filter((one) => one.method === method).length,
    asked: (method) => asked.filter((one) => one.method === method).map(({ args }) => args),
    fetch: (async (url: unknown, init?: RequestInit) => {
      const method = /"methodCalls":\[\["([^"]+)"/.exec(String(init?.body))?.[1];
      await onTheWay(method);
      const answered = await server(url, init);
      await onTheWay(method);
      return answered;
    }) as unknown as typeof fetch,
  };
}
