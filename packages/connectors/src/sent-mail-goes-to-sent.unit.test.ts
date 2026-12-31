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
 *
 * What lies in such a folder goes with it. *2019* in *Archief* would stand in a second
 * *Archief* otherwise, beside the one that has the mail of the first.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MailFolder, SpecialUse } from '@openmig/shared';

let namespace: { prefix: string; delimiter: string };
/** Every folder of the server, with the attributes it lists it with. */
let boxes: Map<string, string[]>;
let made: string[];
/** How many letters a folder holds, where a test says so. Any other holds some. */
let letters: Record<string, number | undefined>;
/** What the server takes no folder in, and says so when it is asked. */
let takesNoneIn: string | undefined;
/** What the server says of a folder it will not make, or undefined. */
let refuses: ((path: string) => string | undefined) | undefined;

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
    async status(path: string) {
      if (path in letters && letters[path] === undefined) throw new Error('Command failed');
      return { path, messages: letters[path] ?? 3 };
    }
    async mailboxCreate(path: string) {
      const inferior = takesNoneIn !== undefined && path.startsWith(`${takesNoneIn}${namespace.delimiter}`);
      const no = inferior ? 'Mailbox does not allow inferior mailboxes' : refuses?.(path);
      if (no !== undefined) throw Object.assign(new Error('Command failed'), { responseStatus: 'NO', responseText: no });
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
/** One in a folder at the top that has this role. */
const within = (underRole: NonNullable<MailFolder['underRole']>, path: string, place?: ReadonlyArray<string>): MailFolder => ({
  ...folder(path, 'normal', place),
  underRole,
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
  letters = {};
  takesNoneIn = undefined;
  refuses = undefined;
});

describe('a folder with a role, at a new account over IMAP', () => {
  const GMAILS = folder('[Gmail]/Verzonden berichten', 'sent', ['Verzonden berichten']);

  it.each([
    ["Gmail's sent mail", GMAILS, 'Verstuurd'],
    ["Gmail's drafts", folder('[Gmail]/Concepten', 'drafts', ['Concepten']), 'Kladjes'],
    ["Outlook's sent mail", folder('Verzonden items', 'sent'), 'Verstuurd'],
    ["somebody's archive", folder('Archives', 'archive'), 'Archief'],
    ["a Dutch Outlook's inbox, over Microsoft's own API", folder('Postvak IN', 'inbox'), 'INBOX'],
  ])('goes to the folder that the server marks as such: %s', async (_whose, theirs, ours) => {
    expect(await target().ensureMailbox(theirs)).toBe(ours);
    expect(made).toEqual([]);
  });

  it('is not the bin or the junk, which a server empties by itself: who took those along wants them kept', async () => {
    expect(await target().ensureMailbox(folder('Verwijderde items', 'trash'))).toBe('Verwijderde items');
    expect(await target().ensureMailbox(folder('Ongewenste e-mail', 'junk'))).toBe('Ongewenste e-mail');
    expect(await target().ensureMailbox(within('trash', 'Verwijderde items/Oud project'))).toBe('Verwijderde items/Oud project');
  });

  it('is where its earlier copies are, whatever else its name leads to by now', async () => {
    // Somebody opened the new account with Outlook, which made one of its own there.
    boxes.set('Verzonden items', []);
    expect(await target().ensureMailbox(folder('Verzonden items', 'sent'), 'Verstuurd')).toBe('Verstuurd');
    expect(await target().ensureMailbox(within('archive', 'Archief van Anna/2019'), 'Verstuurd')).toBe('Verstuurd');
    expect(made).toEqual([]);
    // Unless that one is gone: then as for a folder that has none.
    expect(await target().ensureMailbox(folder('Concepten', 'drafts'), 'Weg')).toBe('Kladjes');
  });

  it('is not the empty one that a mail program made for itself before the migration began', async () => {
    // Outlook, opened on the new account first, makes a *Verzonden items* and a *Concepten*.
    for (const path of ['Verzonden items', 'Concepten', 'Postvak IN']) [boxes, letters] = [boxes.set(path, []), { ...letters, [path]: 0 }];
    expect(await target().ensureMailbox(folder('Verzonden items', 'sent'))).toBe('Verstuurd');
    expect(await target().ensureMailbox(folder('Concepten', 'drafts'))).toBe('Kladjes');
    expect(await target().ensureMailbox(folder('Postvak IN', 'inbox'))).toBe('INBOX');
    // But it is where the server has none of its own, and where it does not say.
    letters = { 'Verzonden items': undefined, Concepten: 0 };
    expect(await target().ensureMailbox(folder('Verzonden items', 'sent'))).toBe('Verzonden items');
    boxes.delete('Kladjes');
    expect(await target().ensureMailbox(folder('Concepten', 'drafts'))).toBe('Concepten');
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

describe('a folder inside one with a role, at a new account over IMAP', () => {
  it.each([
    ['of the archive, by year', within('archive', 'Archief van Anna/2019'), 'Archief/2019'],
    ['deeper', within('archive', 'Archief van Anna/2019/mei'), 'Archief/2019/mei'],
    ['of sent mail', within('sent', 'Verzonden items/2023'), 'Verstuurd/2023'],
    ["of a Dutch Outlook's inbox, where Outlook itself makes them", within('inbox', 'Postvak IN/Project'), 'INBOX/Project'],
    ['of an inbox over IMAP', within('inbox', 'INBOX/Project'), 'INBOX/Project'],
  ])('goes with it: one %s', async (_which, theirs, ours) => {
    expect(await target().ensureMailbox(theirs)).toBe(ours);
    expect(made).toEqual([ours]);
    // And the next pass finds it there.
    expect(await target().ensureMailbox(theirs)).toBe(ours);
    expect(made).toEqual([ours]);
  });

  it('is written as this server writes one, its own names in it too', async () => {
    namespace = { prefix: 'INBOX.', delimiter: '.' };
    boxes = new Map([['INBOX', []], ['INBOX.Verstuurd', ['\\Sent']]]);
    expect(await target().ensureMailbox(within('sent', 'Verzonden items/2023'))).toBe('INBOX.Verstuurd.2023');
    expect(await target().ensureMailbox(within('sent', 'Sent/v1.2', ['Sent', 'v1.2']))).toBe('INBOX.Verstuurd.v1-2');
    // Where every folder stands under INBOX, one in the inbox stands beside it.
    expect(await target().ensureMailbox(within('inbox', 'Postvak IN/Project'))).toBe('INBOX.Project');
  });

  it('stays beside the others that an earlier version put in a folder by the old name', async () => {
    boxes.set('Verzonden items/2022', []);
    expect(await target().ensureMailbox(within('sent', 'Verzonden items/2022'))).toBe('Verzonden items/2022');
    expect(await target().ensureMailbox(within('sent', 'Verzonden items/2023'))).toBe('Verzonden items/2023');
    boxes.set('Postvak IN', []);
    expect(await target().ensureMailbox(within('inbox', 'Postvak IN/Project'))).toBe('Postvak IN/Project');
  });

  it('is the one that is there: by its own names, or else inside the one with the role', async () => {
    boxes.set('Archief/2019', []);
    // One by the old name came later, with nothing of ours in it.
    boxes.set('Archief van Anna', []);
    expect(await target().ensureMailbox(within('archive', 'Archief van Anna/2019'))).toBe('Archief/2019');
    boxes.set('Archief van Anna/2019', []);
    expect(await target().ensureMailbox(within('archive', 'Archief van Anna/2019'))).toBe('Archief van Anna/2019');
    // By its names, also where its path at the old account's server is written otherwise.
    expect(await target().ensureMailbox(within('archive', 'INBOX.Archief van Anna.2019', ['Archief van Anna', '2019']))).toBe('Archief van Anna/2019');
    expect(made).toEqual([]);
  });

  it('is in the inbox however its name is written', async () => {
    expect(await target().ensureMailbox(within('inbox', 'Inbox/Project'))).toBe('INBOX/Project');
    namespace = { prefix: 'INBOX.', delimiter: '.' };
    boxes = new Map([['INBOX', []]]);
    expect(await target().ensureMailbox(within('inbox', 'Inbox/Project'))).toBe('INBOX.Project');
  });

  it('stands by its own names where the server has no such folder, or takes none in it', async () => {
    expect(await target().ensureMailbox(within('inbox', 'Postvak IN/Project'))).toBe('INBOX/Project');
    boxes = marked();
    boxes.set('INBOX', ['\\NoInferiors']);
    expect(await target().ensureMailbox(within('inbox', 'Postvak IN/Project'))).toBe('Postvak IN/Project');
    boxes = new Map([['INBOX', []]]);
    expect(await target().ensureMailbox(within('archive', 'Archief van Anna/2019'))).toBe('Archief van Anna/2019');
  });

  it('stands by its own names where the server says so only when it is asked, on the next pass too', async () => {
    takesNoneIn = 'INBOX';
    made = [];
    expect(await target().ensureMailbox(within('inbox', 'Postvak IN/Project'))).toBe('Postvak IN/Project');
    expect(await target().ensureMailbox(within('inbox', 'Postvak IN/Project'))).toBe('Postvak IN/Project');
    expect(made).toEqual(['Postvak IN/Project']);
    // One that has no other name to go by is said to be refused.
    await expect(target().ensureMailbox(within('inbox', 'INBOX/Project'))).rejects.toThrow(/inferior/);
  });

  it('is one folder by the path it had where the server takes none in any folder', async () => {
    refuses = (path) => (path.includes('/') ? 'Mailbox does not allow inferior mailboxes' : undefined);
    const deep = within('sent', 'INBOX.Sent.2023', ['Sent', '2023']);
    expect(await target().ensureMailbox(deep)).toBe('INBOX.Sent.2023');
    expect(await target().ensureMailbox(deep)).toBe('INBOX.Sent.2023');
    expect(made).toEqual(['INBOX.Sent.2023']);
  });

  it('is not tried elsewhere when the account is full, or has all the folders it may have', async () => {
    for (const code of ['OVERQUOTA', 'LIMIT']) {
      const asked: string[] = [];
      refuses = (path) => (asked.push(path), `[${code}] No more folders`);
      await expect(target().ensureMailbox(within('sent', 'Verzonden items/2023'))).rejects.toThrow(/No more folders/);
      expect(asked).toEqual(['Verstuurd/2023']);
    }
  });
});

describe('what the old account says of such a folder', () => {
  const around = async (): Promise<Record<string, string | undefined>> => {
    const source = new ImapFlowSource({ host: 'mail.example.test', port: 993, tls: true, auth: { user: 'anna', password: 'pw' } });
    return Object.fromEntries((await source.listFolders()).map((f) => [f.path, f.underRole]));
  };

  it('says of each folder which one at the top it lies in, however deep', async () => {
    boxes = new Map([
      ['INBOX', []],
      ['INBOX/Project', []],
      ['Archief', ['\\Archive']],
      ['Archief/2019', []],
      ['Archief/2019/mei', []],
      ['Werk', []],
      ['Werk/Verzonden', ['\\Sent']],
      ['Werk/Verzonden/2020', []],
    ]);
    expect(await around()).toEqual({
      INBOX: undefined,
      'INBOX/Project': 'inbox',
      Archief: undefined,
      'Archief/2019': 'archive',
      'Archief/2019/mei': 'archive',
      Werk: undefined,
      'Werk/Verzonden': undefined,
      'Werk/Verzonden/2020': undefined,
    });
  });

  it('counts from where that server lets the folders begin', async () => {
    namespace = { prefix: 'INBOX.', delimiter: '.' };
    boxes = new Map([['INBOX', []], ['INBOX.Sent', ['\\Sent']], ['INBOX.Sent.2023', []], ['INBOX.Werk.2024', []]]);
    expect(await around()).toEqual({ INBOX: undefined, 'INBOX.Sent': undefined, 'INBOX.Sent.2023': 'sent', 'INBOX.Werk.2024': undefined });
  });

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
