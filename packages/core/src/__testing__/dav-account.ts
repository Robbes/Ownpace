// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A new account at a Nextcloud, for tests without one: its calendars, task lists and address books,
 * and what each of them holds. The writers over it are the real ones.
 *
 * As strict as the real one where being kind would hide a mistake. A calendar that was made for
 * appointments takes no task, and one made for tasks no appointment (403). A second object with a UID
 * that the calendar holds is refused, and so is a collection made where one is already (405).
 */

import type { HttpClient, HttpRequestOptions, HttpResponse } from '../../../connectors/src/dav-http.types.ts';

export const DAV_ACCOUNT_URL = 'https://cloud.example.org/remote.php/dav';
const ROOT = new URL(DAV_ACCOUNT_URL).pathname;

interface Collection {
  name: string;
  readonly book: boolean;
  /** What a calendar may hold; every kind where it says nothing. */
  readonly kinds: ReadonlyArray<string>;
  readonly objects: Map<string, { data: string; etag: string }>;
  /** Thrown away, and still at its address: a Nextcloud keeps it there for a while. */
  binned?: boolean;
}

const answer = (status: number, body = '', headers: Record<string, string> = {}): HttpResponse => ({ status, body, headers });
const refused = (status: number, why: string): HttpResponse =>
  answer(status, `<?xml version="1.0"?><d:error xmlns:d="DAV:" xmlns:s="http://sabredav.org/ns"><s:message>${why}</s:message></d:error>`);
const text = (value: string) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const plain = (value: string) => value.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
const uidOf = (data: string) => /^UID:(.*?)\r?$/m.exec(data)?.[1];

export class DavAccount implements HttpClient {
  /** By its path from the root of the server: `/calendars/anna/work/`. */
  readonly collections = new Map<string, Collection>();
  readonly asked: string[] = [];
  /** It answers no question about this address, as a server in trouble does. */
  troubled: string | undefined;
  /** What happens there just before it is asked something, and just after it did it: somebody works in it, or nobody hears the answer. */
  meanwhile: ((when: 'before' | 'after', asked: string) => void | Promise<void>) | undefined;
  private tick = 0;
  /** How often something changed in a collection, which is its sync token (RFC 6578). */
  private readonly changes = new Map<string, number>();

  /** A collection that is there before the migration starts. */
  has(path: string, name: string, kinds: ReadonlyArray<string> = ['VEVENT', 'VTODO']): void {
    this.collections.set(path, { name, book: path.startsWith('/addressbooks/'), kinds, objects: new Map() });
  }

  /** Its owner throws one away. */
  bin(path: string): void {
    this.collections.get(path)!.binned = true;
  }

  /** What stands in each collection, by the name its owner sees and its address: the UIDs, in order. */
  holds(): Record<string, ReadonlyArray<string>> {
    return Object.fromEntries(
      [...this.collections]
        .filter(([, { binned }]) => !binned)
        .map(([path, { name, objects }]) => [`${name} (${path.split('/')[path.startsWith('/addressbooks/') ? 4 : 3]})`, [...objects.values()].map(({ data }) => uidOf(data) ?? '?').sort()] as const)
        .sort(([a], [b]) => (a < b ? -1 : 1)),
    );
  }

  async request(options: HttpRequestOptions): Promise<HttpResponse> {
    const path = decodeURIComponent(new URL(options.url).pathname).slice(ROOT.length);
    const what = `${options.method} ${path}`;
    this.asked.push(what);
    await this.meanwhile?.('before', what);
    const answered = this.answer(options, path);
    await this.meanwhile?.('after', what);
    return answered;
  }

  /** Somebody puts an object there or changes it, in the account itself, or takes it away (no `data`). */
  writes(path: string, data?: string): void {
    const at = path.slice(0, path.lastIndexOf('/') + 1);
    const { objects } = this.collections.get(at)!;
    this.changes.set(at, (this.changes.get(at) ?? 0) + 1);
    if (data === undefined) objects.delete(path);
    else objects.set(path, { data, etag: `"theirs-${(this.tick += 1)}"` });
  }

  private tokenOf(at: string): string {
    return `http://sabre.io/ns/sync/${this.changes.get(at) ?? 0}`;
  }

  private answer(options: HttpRequestOptions, path: string): HttpResponse {
    const body = String(options.body ?? '');
    const header = (name: string) => Object.entries(options.headers ?? {}).find(([key]) => key.toLowerCase() === name)?.[1];
    const dir = path.endsWith('/') ? path : `${path}/`;
    const collection = this.collections.get(dir);
    switch (options.method) {
      case 'PROPFIND': {
        if (dir === this.troubled) return answer(503);
        // What lies in it is asked for (Depth 1), which a list of the account's collections does not say.
        if (collection && header('depth') === '1') {
          const members = [...collection.objects].map(([at, { etag }]) => this.response(at, `<d:resourcetype/><d:getetag>${etag}</d:getetag>`));
          return this.multistatus([this.described(dir), ...members]);
        }
        const home = /^\/(calendars\/[^/]+|addressbooks\/users\/[^/]+)\/$/.test(dir);
        if (!collection && !home) return answer(404);
        const listed = collection ? [dir] : [...this.collections.keys()].filter((at) => at.startsWith(dir));
        return this.multistatus(listed.map((at) => this.described(at)));
      }
      case 'MKCALENDAR':
      case 'MKCOL': {
        if (collection) return refused(405, 'The resource you tried to create already exists');
        this.collections.set(dir, {
          name: plain(/<(?:\w+:)?displayname>([^<]*)</.exec(body)?.[1] ?? ''),
          book: options.method === 'MKCOL',
          kinds: [...body.matchAll(/<(?:\w+:)?comp name="(\w+)"/g)].map((kind) => kind[1]!),
          objects: new Map(),
        });
        return answer(201);
      }
      case 'REPORT': {
        if (!collection) return answer(404);
        const kind = /comp-filter name="(VEVENT|VTODO)"/.exec(body)?.[1];
        const data = collection.book ? 'card:address-data' : 'cal:calendar-data';
        return this.multistatus(
          [...collection.objects]
            .filter(([, object]) => kind === undefined || object.data.includes(`BEGIN:${kind}`))
            .map(([at, object]) => this.response(at, `<d:getetag>${object.etag}</d:getetag><${data}>${text(object.data)}</${data}>`)),
        );
      }
    }
    const inside = this.collections.get(path.slice(0, path.lastIndexOf('/') + 1));
    const held = inside?.objects.get(path);
    switch (options.method) {
      case 'PUT': {
        // What has to be so is looked at first, as SabreDAV does.
        if (header('if-match') !== undefined && held?.etag !== header('if-match')) return answer(412);
        if (!inside) return refused(409, 'Parent node does not exist');
        if (header('if-none-match') === '*' && held) return answer(412);
        const kind = /BEGIN:(VEVENT|VTODO|VCARD)/.exec(body)?.[1] ?? '';
        if (!inside.book && inside.kinds.length > 0 && !inside.kinds.includes(kind)) {
          return refused(403, `This calendar only supports ${inside.kinds.join(', ')}. We found a ${kind}`);
        }
        if (!held && [...inside.objects.values()].some(({ data }) => uidOf(data) === uidOf(body))) {
          return refused(400, 'Calendar object with uid already exists in this calendar collection.');
        }
        const etag = `"${(this.tick += 1)}"`;
        const at = path.slice(0, path.lastIndexOf('/') + 1);
        this.changes.set(at, (this.changes.get(at) ?? 0) + 1);
        inside.objects.set(path, { data: body, etag });
        return answer(held ? 204 : 201, '', { etag });
      }
      case 'GET':
      case 'HEAD':
        return held ? answer(200, options.method === 'GET' ? held.data : '', { etag: held.etag }) : answer(404);
      case 'DELETE':
        // With all that is in it. Held to its sync token where the request says one, as SabreDAV does (RFC 6578 §5).
        if (collection && !collection.binned) {
          if (header('if') !== undefined && !header('if')!.includes(`<${this.tokenOf(dir)}>`)) return answer(412);
          if (collection.book) this.collections.delete(dir);
          else collection.binned = true;
          return answer(204);
        }
        if (!held) return answer(404);
        if (header('if-match') !== undefined && header('if-match') !== held.etag) return answer(412);
        inside!.objects.delete(path);
        this.changes.set(path.slice(0, path.lastIndexOf('/') + 1), (this.changes.get(path.slice(0, path.lastIndexOf('/') + 1)) ?? 0) + 1);
        return answer(204);
    }
    return answer(501);
  }

  private described(at: string): string {
    const { name, book, kinds, binned } = this.collections.get(at)!;
    return this.response(
      at,
      `<d:resourcetype><d:collection/>${binned ? '<nc:deleted-calendar/>' : book ? '<card:addressbook/>' : '<cal:calendar/>'}</d:resourcetype><d:displayname>${text(name)}</d:displayname><d:sync-token>${this.tokenOf(at)}</d:sync-token>` +
        (book ? '' : `<cal:supported-calendar-component-set>${kinds.map((kind) => `<cal:comp name="${kind}"/>`).join('')}</cal:supported-calendar-component-set>`),
    );
  }

  private response(at: string, prop: string): string {
    const href = `${ROOT}${at}`.split('/').map(encodeURIComponent).join('/');
    return `<d:response><d:href>${href}</d:href><d:propstat><d:prop>${prop}</d:prop><d:status>HTTP/1.1 200 OK</d:status></d:propstat></d:response>`;
  }

  private multistatus(responses: ReadonlyArray<string>): HttpResponse {
    return answer(
      207,
      `<?xml version="1.0"?><d:multistatus xmlns:d="DAV:" xmlns:cal="urn:ietf:params:xml:ns:caldav" xmlns:card="urn:ietf:params:xml:ns:carddav" xmlns:nc="http://nextcloud.com/ns">${responses.join('')}</d:multistatus>`,
    );
  }
}
