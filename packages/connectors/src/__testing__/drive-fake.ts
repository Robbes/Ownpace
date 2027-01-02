// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A GOOGLE DRIVE THAT ANSWERS WHAT THE SHARING IS READ WITH (workplan 0052 T7):
 * its files and folders by the questions that a pass and the reading ask, so that
 * the path in a row is made by the code that names a copy, and not by the test.
 */

import type { DriveTransport } from '../google-drive-source.types.ts';

export const DRIVE_FOLDER = 'application/vnd.google-apps.folder';
/** What `root` is called by its own number. */
export const MY_DRIVE = 'my-drive';

export interface DriveThing {
  readonly id: string;
  readonly name: string;
  /** The folder it is in: at the top of My Drive, unless said. `null` for one that is in none. */
  readonly in?: string | null;
  /** A PDF, unless said. */
  readonly mimeType?: string;
  /** Who can open it beside its owner. */
  readonly permissions?: ReadonlyArray<Record<string, unknown>>;
  /** `false` for what somebody else owns. */
  readonly ownedByMe?: false;
  readonly driveId?: string;
  readonly createdTime?: string;
}

export const reader = (emailAddress: string) => ({ type: 'user', role: 'reader', emailAddress });

export class FakeDrive {
  things: ReadonlyArray<DriveThing>;
  /** An answer in place of its own, for every question whose address matches. */
  refuses?: { readonly when: RegExp; readonly status: number; readonly body: string };
  readonly asked: string[] = [];

  constructor(things: ReadonlyArray<DriveThing>) {
    this.things = things;
  }

  private shown({ in: parent = MY_DRIVE, ownedByMe, permissions = [], mimeType = 'application/pdf', ...thing }: DriveThing) {
    return {
      ...thing,
      mimeType,
      ownedByMe: ownedByMe !== false,
      ...(parent === null ? {} : { parents: [parent] }),
      permissions: [{ type: 'user', role: 'owner', emailAddress: 'ada@example.org' }, ...permissions],
    };
  }

  readonly transport: DriveTransport = async (address) => {
    this.asked.push(decodeURIComponent(address));
    const answer = (status: number, body: unknown) => ({
      ok: status < 400,
      status,
      json: async () => body,
      text: async () => (typeof body === 'string' ? body : JSON.stringify(body)),
      arrayBuffer: async () => new ArrayBuffer(0),
    });
    if (this.refuses?.when.test(decodeURIComponent(address))) return answer(this.refuses.status, this.refuses.body);
    const url = new URL(address);
    const [, one] = /\/files\/([^/]+)$/.exec(url.pathname) ?? [];
    if (one !== undefined) {
      if (one === 'root' || one === MY_DRIVE) return answer(200, { id: MY_DRIVE, name: 'My Drive', ownedByMe: true });
      const found = this.things.find(({ id }) => id === decodeURIComponent(one));
      return found ? answer(200, this.shown(found)) : answer(404, '{"error":{"code":404,"message":"File not found"}}');
    }
    const q = url.searchParams.get('q') ?? '';
    const folder = /'([^']+)' in parents/.exec(q)?.[1];
    const files = this.things.map((thing) => this.shown(thing)).filter(
      (file) =>
        (!q.includes("'me' in owners") || file.ownedByMe) &&
        (folder === undefined || file.parents?.[0] === (folder === 'root' ? MY_DRIVE : folder)) &&
        (!q.includes(`mimeType='${DRIVE_FOLDER}'`) || file.mimeType === DRIVE_FOLDER) &&
        (!q.includes(`mimeType!='${DRIVE_FOLDER}'`) || file.mimeType !== DRIVE_FOLDER),
    );
    return answer(200, { files });
  };
}
