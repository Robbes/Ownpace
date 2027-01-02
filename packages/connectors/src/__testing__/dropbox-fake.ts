// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A DROPBOX ON THIS MACHINE, as far as its sharing goes (workplan 0055 T6): what
 * it holds, who it is shared with, and the links to it.
 *
 * It answers as Dropbox's own type descriptions say. A page goes by its cursor
 * and not by how often it was asked, and a cursor that was never given is
 * refused. The mark on a shared file is there only where it was asked for. Who
 * has something through a folder above it comes along, marked as such, until
 * somebody asks for it to be left out. And every link and every folder carries
 * an address, with `KEY` in it, which may be in nothing that Ownpace keeps.
 *
 * No test of ours can say what a real Dropbox answers. This is what its
 * descriptions promise.
 */

import type { DropboxTransport } from '../dropbox-file-source.types.ts';

type Json = Record<string, unknown>;

/** What stands in a link's address, and may stand nowhere else. */
export const KEY = 'AnyoneWhoHasThisGetsIn';

export const tag = (name: string) => ({ '.tag': name });

/** Somebody with an account in a folder's or a file's list. */
export const user = (email: string, access: string, over: Json = {}): Json => ({
  access_type: tag(access),
  is_inherited: false,
  user: { account_id: `dbid:${email}`, email, display_name: `The name of ${email}`, same_team: false },
  ...over,
});
/** The account itself, which is in every list of its own things. */
export const ME = user('me@example.org', 'owner');
export const group = (name: string, access: string): Json => ({
  access_type: tag(access),
  is_inherited: false,
  group: { group_id: `g:${name}`, group_name: name, member_count: 4 },
});
/** Somebody who was invited, and has not accepted. */
export const invitee = (email: string, access: string): Json => ({
  access_type: tag(access),
  is_inherited: false,
  invitee: { '.tag': 'email', email },
});

/** A shared folder, by its path, or one that was taken out of this Dropbox. Its id is `sf:` and the path. */
export const sharedFolder = (path: string | undefined, over: Json = {}): Json => ({
  access_type: tag('owner'),
  name: path?.split('/').pop() ?? 'Taken out',
  shared_folder_id: `sf:${path ?? 'taken out'}`,
  preview_url: `https://www.dropbox.com/scl/fo/${KEY}`,
  ...(path === undefined ? {} : { path_display: path, path_lower: path.toLowerCase() }),
  ...over,
});
/** A file or a folder in the tree. Its id is `id:` and the path. */
export const entry = (kind: 'file' | 'folder', path: string, over: Json = {}): Json => ({
  '.tag': kind,
  id: `id:${path}`,
  name: path.split('/').pop()!,
  path_display: path,
  path_lower: path.toLowerCase(),
  ...over,
});
/** A file in the tree that is shared by itself. */
export const sharedFile = (path: string, over: Json = {}): Json => entry('file', path, { has_explicit_shared_members: true, ...over });
/** A link to a file, which anybody can open unless `permissions` says otherwise. */
export const link = (path: string | undefined, over: Json = {}, permissions: Json = { resolved_visibility: tag('public') }): Json => ({
  '.tag': 'file',
  url: `https://www.dropbox.com/scl/fi/${KEY}?rlkey=${KEY}&dl=0`,
  id: `id:${path}`,
  name: path?.split('/').pop() ?? 'Elsewhere.pdf',
  ...(path === undefined ? {} : { path_lower: path.toLowerCase() }),
  link_permissions: { can_revoke: true, link_access_level: tag('viewer'), ...permissions },
  ...over,
});

/** As Dropbox's descriptions have it: the error's tag, and the permission the route asks for. */
export const MISSING_SCOPE = {
  status: 401,
  body: JSON.stringify({ error_summary: 'missing_scope/..', error: { '.tag': 'missing_scope', required_scope: 'sharing.read' } }),
};

/** What it holds. Each list is a list of pages. */
export interface DropboxHolds {
  readonly folders?: ReadonlyArray<ReadonlyArray<Json>>;
  readonly folderMembers?: Readonly<Record<string, ReadonlyArray<Json>>>;
  readonly tree?: ReadonlyArray<ReadonlyArray<Json>>;
  readonly fileMembers?: Readonly<Record<string, ReadonlyArray<Json>>>;
  readonly links?: ReadonlyArray<ReadonlyArray<Json>>;
  /** What a route answers instead, by its path. */
  readonly refuses?: Readonly<Record<string, { readonly status: number; readonly body: string }>>;
}

export class FakeDropbox {
  holds: DropboxHolds;
  /** Each question, in the order it came. */
  readonly calls: Array<{ readonly route: string; readonly arg: Json; readonly bearer?: string | undefined }> = [];
  /** What came to the door that gives a token. */
  readonly signIns: Array<Record<string, string>> = [];
  /** What each cursor goes on with. */
  private readonly waiting = new Map<string, () => Json>();

  constructor(holds: DropboxHolds = {}) {
    this.holds = holds;
  }

  /** The routes that were asked. */
  get asked(): string[] {
    return this.calls.map(({ route }) => route);
  }

  private paged(route: string, pages: ReadonlyArray<Json>, at = 0): Json {
    if (at + 1 >= pages.length) return { ...pages[at] };
    const cursor = `${route}#${this.waiting.size}`;
    this.waiting.set(cursor, () => this.paged(route, pages, at + 1));
    return { ...pages[at], cursor };
  }

  private answer(route: string, arg: Json): Json | undefined {
    if (arg['cursor'] !== undefined) return this.waiting.get(String(arg['cursor']))?.();
    const { folders = [[]], folderMembers = {}, tree = [[]], fileMembers = {}, links = [[]] } = this.holds;
    const nobodyElse: ReadonlyArray<Json> = [{ users: [ME], groups: [], invitees: [] }];
    switch (route) {
      case 'sharing/list_folders':
        return this.paged(route, folders.map((entries) => ({ entries })));
      case 'sharing/list_folder_members':
        return this.paged(route, folderMembers[String(arg['shared_folder_id'])] ?? nobodyElse);
      case 'sharing/list_file_members':
        return this.paged(route, fileMembers[String(arg['file'])] ?? nobodyElse);
      case 'sharing/list_shared_links':
        // Asked without a path it always gives a cursor, so the last page has one as well.
        return {
          cursor: 'nothing after this',
          ...this.paged(route, links.map((page, i) => ({ links: page, has_more: i + 1 < links.length }))),
        };
      case 'files/list_folder': {
        const root = String(arg['path']).toLowerCase();
        const marked = arg['include_has_explicit_shared_members'] === true;
        const inIt = (one: Json) => root === '' || one['path_lower'] === root || String(one['path_lower']).startsWith(`${root}/`);
        return this.paged(
          route,
          tree.map((entries, i) => ({
            entries: entries
              .filter(inIt)
              .map(({ has_explicit_shared_members: mark, ...one }) => (marked && mark !== undefined ? { ...one, has_explicit_shared_members: mark } : one)),
            has_more: i + 1 < tree.length,
          })),
        );
      }
      default:
        return undefined;
    }
  }

  private ask(route: string, arg: Json, bearer?: string): { readonly status: number; readonly body: string } {
    this.calls.push({ route, arg, bearer });
    const refused = this.holds.refuses?.[route];
    if (refused) return refused;
    const said = this.answer(route, arg);
    return said === undefined
      ? { status: 409, body: JSON.stringify({ error_summary: 'invalid_cursor/', error: tag('invalid_cursor') }) }
      : { status: 200, body: JSON.stringify(said) };
  }

  /** As the source is handed one, whatever address it asks at. */
  readonly transport: DropboxTransport = async (url, init) => {
    const { status, body } = this.ask(url.split('/2/')[1] ?? url, JSON.parse(init.body ?? '{}') as Json);
    return {
      ok: status === 200,
      status,
      json: async () => JSON.parse(body) as unknown,
      arrayBuffer: async () => new ArrayBuffer(0),
      text: async () => body,
    };
  };

  /** In the place of `flooredFetch`, for a door that opens the source itself: a token first, and then the questions. */
  readonly fetch = async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
    const url = new URL(input instanceof Request ? input.url : input);
    const sent = typeof init?.body === 'string' ? init.body : '';
    if (url.host !== 'api.dropboxapi.com') throw new Error(`no Dropbox is asked at ${url.host}`);
    if (url.pathname === '/oauth2/token') {
      this.signIns.push(Object.fromEntries(new URLSearchParams(sent)));
      return Response.json({ access_token: `a-token-${this.signIns.length}`, token_type: 'bearer', expires_in: 14_400 });
    }
    const bearer = new Headers(init?.headers).get('authorization') ?? undefined;
    const { status, body } = this.ask(url.pathname.slice('/2/'.length), JSON.parse(sent === '' ? '{}' : sent) as Json, bearer);
    return new Response(body, { status, headers: { 'content-type': 'application/json' } });
  };
}
