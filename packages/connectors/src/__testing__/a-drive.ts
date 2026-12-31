// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A DRIVE THAT ANSWERS WHAT THE SOURCE ASKS (workplan 0042 T11), held in memory.
 *
 * `files.list` by parent, kind, bin and window, in pages; a file's own metadata, its bytes,
 * and a document's export. As at Google, a name says nothing: files and folders of one name
 * lie in one folder, a name holds a slash, and a file has parents and an id, never a path.
 * It gives a folder's files in no order that means anything (`listedAs`), since Google
 * promises none. Anything else it is asked is a 404 with the question in it.
 */

import type { DriveResponse, DriveTransport } from '../google-drive-source.types.ts';

export const FOLDER = 'application/vnd.google-apps.folder';
export const DOCUMENT = 'application/vnd.google-apps.document';
/** The real id behind the alias `root`, which is what a file's `parents` name. */
export const MY_DRIVE = 'the-root-of-my-drive';

export interface Kept {
  readonly id: string;
  name: string;
  readonly mimeType?: string;
  parents?: readonly string[];
  /** Its bytes; a document's are what it is exported as. */
  content?: string;
  readonly createdTime?: string;
  modifiedTime?: string;
  trashed?: boolean;
}

export class ADrive {
  readonly kept = new Map<string, Kept>();
  /** Every question, decoded. */
  readonly asked: string[] = [];
  pageSize = 100;
  /** The order a listing comes in: as put in, unless a test turns it about. */
  listedAs: (files: Kept[]) => Kept[] = (files) => files;

  constructor(...kept: ReadonlyArray<Kept>) {
    for (const one of kept) this.put(one);
  }

  put(one: Kept): void {
    this.kept.set(one.id, { parents: [MY_DRIVE], ...one });
  }

  readonly transport: DriveTransport = async (asked) => {
    const url = new URL(asked);
    this.asked.push(decodeURIComponent(asked));
    const [, id, exported] = /\/files(?:\/([^/]+)(\/export)?)?$/.exec(url.pathname) ?? [];
    if (id === undefined) return this.list(url);
    const one = this.kept.get(id);
    if (id === 'root') return answer({ id: MY_DRIVE });
    if (one === undefined) return answer(`no file ${id}`, 404);
    if (exported || url.searchParams.get('alt') === 'media') return answer(one.content ?? '');
    return answer(this.metadata(one));
  };

  private list(url: URL): DriveResponse {
    const q = url.searchParams.get('q') ?? '';
    const parent = /'([^']+)' in parents/.exec(q)?.[1];
    const since = /modifiedTime >= '([^']+)'/.exec(q)?.[1];
    const found = this.listedAs(
      [...this.kept.values()].filter(
        (one) =>
          (one.trashed ?? false) === q.includes('trashed=true') &&
          (parent === undefined || one.parents!.includes(parent === 'root' ? MY_DRIVE : parent)) &&
          (one.mimeType === FOLDER) === q.includes(`mimeType='${FOLDER}'`) &&
          (since === undefined || (one.modifiedTime ?? '') >= since),
      ),
    );
    const from = Number(url.searchParams.get('pageToken') ?? 0);
    const until = from + this.pageSize;
    return answer({
      files: found.slice(from, until).map((one) => this.metadata(one)),
      ...(until < found.length ? { nextPageToken: String(until) } : {}),
    });
  }

  private metadata({ content, trashed: _trashed, ...one }: Kept): object {
    const document = one.mimeType?.startsWith('application/vnd.google-apps.');
    return {
      mimeType: 'application/pdf',
      ...one,
      ...(document ? {} : { size: String(content?.length ?? 0), md5Checksum: `md5 of ${content ?? ''}` }),
    };
  }
}

function answer(said: unknown, status = 200): DriveResponse {
  const text = typeof said === 'string' ? said : JSON.stringify(said);
  return {
    ok: status < 400,
    status,
    json: async () => said,
    text: async () => text,
    arrayBuffer: async () => new TextEncoder().encode(text).buffer as ArrayBuffer,
  };
}
