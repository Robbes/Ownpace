// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * AN ACCOUNT AT A DAV SERVER, FOR TESTS OF WHAT IS REMOVED THERE (workplan 0190). It writes down each request. A DELETE of a folder takes along all
 * that is in it, and a folder's version changes with what is put in it, as at a Nextcloud. What a server may do otherwise is an option.
 */

import type { HttpClient, HttpRequestOptions, HttpResponse } from '../caldav-target-writer.ts';

type Kind = 'folder' | 'file' | 'calendar' | 'addressbook' | 'item';
interface Thing {
  kind: Kind;
  version: number;
  name?: string;
  /** What no other one has, also not one that is put in its place. */
  readonly number: string;
}

export interface DavAccountOptions {
  /** As sabre/dav is read: 412 to a folder's `If-Match`, whatever it says. */
  readonly noIfMatchForFolders?: boolean;
  /** It gives no version, or a weak one. */
  readonly versions?: 'none' | 'weak';
  readonly noSyncToken?: boolean;
  /** It says the number of a folder, as a Nextcloud does: where it makes one, and where it is asked for it. */
  readonly saysNumbers?: boolean;
  /** Which calendar the server puts invitations in. */
  readonly defaultCalendar?: string;
  /** Instead of its own answer, by the method, its address and how often that method was asked. Undefined is its own. */
  readonly answers?: (method: string, path: string, times: number) => Partial<HttpResponse> | undefined;
  /** What somebody else does right before a request is carried out. */
  readonly meanwhile?: (method: string, path: string, times: number, account: DavAccount) => void;
}

export interface DavAccount {
  readonly client: HttpClient;
  readonly sent: ReadonlyArray<{ readonly method: string; readonly path: string; readonly headers: Record<string, string> }>;
  /** Of these, the ones that change something. */
  readonly changing: () => string[];
  readonly put: (path: string, kind: Kind, name?: string) => void;
  readonly edit: (path: string) => void;
  readonly drop: (path: string) => void;
  readonly has: (path: string) => boolean;
}

const READS = new Set(['PROPFIND', 'REPORT', 'GET', 'HEAD', 'OPTIONS']);
const escaped = (text: string): string => text.replace(/&/g, '&amp;').replace(/</g, '&lt;');

/** `root` is the path of the address that the writer is set up with. */
export function davAccount(root: string, options: DavAccountOptions = {}): DavAccount {
  const things = new Map<string, Thing>();
  const sent: Array<{ method: string; path: string; headers: Record<string, string> }> = [];
  const parentOf = (path: string): string => path.slice(0, path.lastIndexOf('/'));
  let clock = 1;
  const touch = (path: string): void => {
    for (let at = parentOf(path); at !== ''; at = parentOf(at)) {
      const one = things.get(at);
      if (one) one.version = ++clock;
    }
  };
  const tag = (one: Thing): string | undefined => (options.versions === 'none' ? undefined : `${options.versions === 'weak' ? 'W/' : ''}"v${one.version}"`);
  const token = (one: Thing): string => `http://sync.example/ns/${one.version}`;
  const isPlace = (one: Thing | undefined): one is Thing => one !== undefined && one.kind !== 'file' && one.kind !== 'item';

  const account: DavAccount = {
    sent,
    changing: () => sent.filter(({ method }) => !READS.has(method)).map(({ method, path }) => `${method} ${path}`),
    put: (path, kind, name) => {
      things.set(path, { kind, version: ++clock, number: `${++clock}ocabc`, ...(name !== undefined ? { name } : {}) });
      touch(path);
    },
    edit: (path) => {
      things.get(path)!.version = ++clock;
      touch(path);
    },
    drop: (path) => {
      for (const at of [...things.keys()]) if (at === path || at.startsWith(`${path}/`)) things.delete(at);
      touch(path);
    },
    has: (path) => things.has(path),
    client: {
      request: async ({ method, url, headers = {} }: HttpRequestOptions): Promise<HttpResponse> => {
        const path = decodeURIComponent(new URL(url).pathname).replace(/\/$/, '');
        sent.push({ method, path, headers });
        const times = sent.filter((one) => one.method === method).length;
        options.meanwhile?.(method, path, times, account);
        const says = (status: number, body = '', more: Record<string, string> = {}): HttpResponse => ({ status, body, headers: more, ...options.answers?.(method, path, times) });
        const one = things.get(path);

        if (method === 'PROPFIND') {
          if (path === `${root}/principal`) return says(207, multistatus(`${shown(path, '<c:schedule-inbox-URL><d:href>' + root + '/inbox/</d:href></c:schedule-inbox-URL>')}`));
          if (path === `${root}/inbox`) {
            const its = options.defaultCalendar;
            return says(207, multistatus(shown(path, its === undefined ? '' : `<c:schedule-default-calendar-URL><d:href>${its}/</d:href></c:schedule-default-calendar-URL>`)));
          }
          if (one === undefined) return says(404);
          const inIt = headers.Depth === '1' ? [...things].filter(([at]) => parentOf(at) === path) : [];
          return says(207, multistatus([[path, one] as const, ...inIt].map(([at, it]) => shown(at, propertiesOf(it), isPlace(it))).join('')));
        }
        if (method === 'HEAD' || method === 'GET') {
          if (one === undefined) return says(404);
          const etag = tag(one);
          return says(200, method === 'GET' ? 'BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nUID:1\r\nEND:VEVENT\r\nEND:VCALENDAR' : '', etag === undefined ? {} : { etag });
        }
        if (method.startsWith('MK')) {
          if (one !== undefined) return says(405);
          if (parentOf(path) !== root && !things.has(parentOf(path)) && method === 'MKCOL' && !path.includes('/addressbooks/')) return says(409);
          const answer = says(201);
          if (answer.status !== 201) return answer;
          account.put(path, method === 'MKCALENDAR' ? 'calendar' : path.includes('/addressbooks/') ? 'addressbook' : 'folder');
          return options.saysNumbers ? { ...answer, headers: { ...answer.headers, 'oc-fileid': things.get(path)!.number } } : answer;
        }
        if (method === 'DELETE') {
          if (one === undefined) return says(headers['If-Match'] === undefined ? 404 : 412);
          const ifMatch = headers['If-Match'];
          if (ifMatch !== undefined && (ifMatch !== tag(one) || (isPlace(one) && options.noIfMatchForFolders))) return says(412);
          if (headers.If !== undefined && headers.If !== `(<${token(one)}>)`) return says(412);
          const answer = says(204);
          if (answer.status === 204) account.drop(path);
          return answer;
        }
        return says(501);
      },
    },
  };

  const shown = (path: string, properties: string, isAPlace = true): string =>
    `<d:response><d:href>${escaped(encodeURI(path))}${isAPlace ? '/' : ''}</d:href><d:propstat><d:prop>${properties}</d:prop><d:status>HTTP/1.1 200 OK</d:status></d:propstat></d:response>`;
  const multistatus = (all: string): string => `<?xml version="1.0"?><d:multistatus xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav">${all}</d:multistatus>`;
  const propertiesOf = (one: Thing): string => {
    const etag = tag(one);
    const type = { folder: '<d:collection/>', file: '', item: '', calendar: '<d:collection/><c:calendar/>', addressbook: '<d:collection/><card:addressbook/>' }[one.kind];
    return (
      `<d:resourcetype>${type}</d:resourcetype>` +
      (one.name !== undefined ? `<d:displayname>${escaped(one.name)}</d:displayname>` : '') +
      (etag !== undefined ? `<d:getetag>${etag.replace(/"/g, '&quot;')}</d:getetag>` : '') +
      (options.saysNumbers ? `<oc:id xmlns:oc="http://owncloud.org/ns">${one.number}</oc:id>` : '') +
      (one.kind === 'calendar' || one.kind === 'addressbook'
        ? `${options.noSyncToken ? '' : `<d:sync-token>${token(one)}</d:sync-token>`}<d:current-user-principal><d:href>${root}/principal/</d:href></d:current-user-principal>`
        : '')
    );
  };
  return account;
}
