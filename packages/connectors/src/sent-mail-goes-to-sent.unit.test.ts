// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * SENT MAIL GOES TO *SENT* (0092 T10, 2026-12-31).
 *
 * *"Left empty, the copies go into the account's own folders"*, the app says where
 * somebody chooses a folder. Of an account at Gmail the sent mail lies in
 * `[Gmail]/Verzonden berichten`. In the new account it was put in a folder *Verzonden
 * berichten* in a folder *[Gmail]*, and that account's own *Sent* stayed empty. Outlook's
 * *Verzonden items* got a second folder beside *Sent* at every new account over IMAP,
 * and a Dutch Outlook's *Postvak IN*, read over Microsoft's own API, one beside the
 * inbox. The JMAP end went by the role all along, for a folder at the top.
 *
 * The IMAP end went by the path alone, because a removal knew the path alone. Since the
 * folder of a copy is written down with it (T7) it need not. Here is a made-up server
 * that marks its folders (RFC 6154), or does not.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MailFolder, SpecialUse } from '@openmig/shared';

let namespace: { prefix: string; delimiter: string };
/** Every folder of the server, with the attributes it lists it with. */
let boxes: Map<string, string[]>;
let made: string[];

vi.mock('imapflow', () => ({
  ImapFlow: class {
    capabilities = new Map([['UIDPLUS', true]]);
    readonly namespace = namespace;
    on(): void {}
    async connect(): Promise<void> {}
    async logout(): Promise<void> {}
    close(): void {}
    async list() {
      return [...boxes].map(([path, flags]) => ({
        path,
        name: path.split(namespace.delimiter).at(-1),
        delimiter: namespace.delimiter,
        flags: new Set(flags),
      }));
    }
    async mailboxCreate(path: string) {
      made.push(path);
      boxes.set(path, []);
      return { path, created: true };
    }
  },
}));

const { ImapFlowDavMailTarget } = await import('./imapflow-dav-target.ts');
const { ImapFlowSource } = await import('./imapflow-source.ts');

const target = () => new ImapFlowDavMailTarget({ host: 'mail.example.test', port: 993, tls: true, username: 'anna', password: 'pw' });
const folder = (path: string, specialUse: SpecialUse, place?: ReadonlyArray<string>): MailFolder => ({
  path,
  name: path.split('/').at(-1)!,
  specialUse,
  ...(place ? { place } : {}),
});
/** A provider in the Netherlands, with its own words for its folders. */
const marked = (): Map<string, string[]> =>
  new Map([
    ['INBOX', []],
    ['Verstuurd', ['\\Sent']],
    ['Kladjes', ['\\Drafts']],
    ['Ongewenst', ['\\Junk']],
    ['Weggegooid', ['\\Trash']],
    ['Archief', ['\\Archive']],
  ]);

beforeEach(() => {
  namespace = { prefix: '', delimiter: '/' };
  boxes = marked();
  made = [];
});

describe('a folder with a role, at a new account over IMAP', () => {
  const GMAILS = folder('[Gmail]/Verzonden berichten', 'sent', ['Verzonden berichten']);

  it.each([
    ["Gmail's sent mail", GMAILS, 'Verstuurd'],
    ["Gmail's drafts", folder('[Gmail]/Concepten', 'drafts', ['Concepten']), 'Kladjes'],
    ["Outlook's sent mail", folder('Verzonden items', 'sent'), 'Verstuurd'],
    ["Outlook's junk", folder('Ongewenste e-mail', 'junk'), 'Ongewenst'],
    ["Outlook's bin", folder('Verwijderde items', 'trash'), 'Weggegooid'],
    ["somebody's archive", folder('Archives', 'archive'), 'Archief'],
    ["a Dutch Outlook's inbox, over Microsoft's own API", folder('Postvak IN', 'inbox'), 'INBOX'],
  ])('goes to the folder that the server marks as such: %s', async (_whose, theirs, ours) => {
    expect(await target().ensureMailbox(theirs)).toBe(ours);
    expect(made).toEqual([]);
  });

  it('is made at the top at a server that marks none', async () => {
    boxes = new Map([['INBOX', []]]);
    expect(await target().ensureMailbox(GMAILS)).toBe('Verzonden berichten');
    expect(await target().ensureMailbox(folder('Verzonden items', 'sent'))).toBe('Verzonden items');
    expect(made).toEqual(['Verzonden berichten', 'Verzonden items']);
  });

  it('stays the one that an earlier version made, so that a migration that runs goes on as it is', async () => {
    for (const path of ['[Gmail]/Verzonden berichten', 'Verzonden items', 'Postvak IN']) boxes.set(path, []);
    expect(await target().ensureMailbox(GMAILS)).toBe('[Gmail]/Verzonden berichten');
    expect(await target().ensureMailbox(folder('Verzonden items', 'sent'))).toBe('Verzonden items');
    expect(await target().ensureMailbox(folder('Postvak IN', 'inbox'))).toBe('Postvak IN');
    expect(made).toEqual([]);
  });

  it('is a folder like any other under the one that the migration was given', async () => {
    expect(await target().ensureMailbox(folder('Oud/[Gmail]/Verzonden berichten', 'sent', ['Oud', 'Verzonden berichten']))).toBe('Oud/Verzonden berichten');
    expect(await target().ensureMailbox(folder('Oud/Verzonden items', 'sent'))).toBe('Oud/Verzonden items');
  });

  it('is found at a server with dots too, and one without a role keeps its name there', async () => {
    namespace = { prefix: 'INBOX.', delimiter: '.' };
    boxes = new Map([['INBOX', []], ['INBOX.Verstuurd', ['\\Sent']]]);
    expect(await target().ensureMailbox(GMAILS)).toBe('INBOX.Verstuurd');
    expect(await target().ensureMailbox(folder('Sent', 'normal'))).toBe('INBOX.Sent');
  });
});

describe('what the old account says of such a folder', () => {
  const read = async (): Promise<Record<string, ReadonlyArray<string> | undefined>> => {
    const source = new ImapFlowSource({ host: 'mail.example.test', port: 993, tls: true, auth: { user: 'anna', password: 'pw' } });
    return Object.fromEntries((await source.listFolders()).map((f) => [f.path, f.place]));
  };

  it("leaves behind Gmail's [Gmail], which holds no mail and only leads to them", async () => {
    boxes = new Map([
      ['INBOX', []],
      ['Werk', []],
      ['Werk/Verzonden', []],
      ['[Gmail]', ['\\HasChildren', '\\Noselect']],
      ['[Gmail]/Concepten', ['\\Drafts']],
      ['[Gmail]/Met ster', ['\\Flagged']],
      ['[Gmail]/Verzonden berichten', ['\\Sent']],
    ]);
    expect(await read()).toEqual({
      INBOX: undefined,
      Werk: undefined,
      'Werk/Verzonden': undefined,
      '[Gmail]/Concepten': ['Concepten'],
      '[Gmail]/Met ster': undefined,
      '[Gmail]/Verzonden berichten': ['Verzonden berichten'],
    });
  });

  it('leaves one with a role in a real folder where its owner put it', async () => {
    boxes = new Map([['INBOX', []], ['Werk', []], ['Werk/Verzonden', ['\\Sent']]]);
    expect(await read()).toEqual({ INBOX: undefined, Werk: undefined, 'Werk/Verzonden': undefined });
  });
});
