// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHO A DROPBOX IS SHARED WITH (workplan 0055 T6; the owner, 2027-01-01:
 * *"Sharing: add the reading in alpha 61."*).
 *
 * Until this, Ownpace read none of it, and the Sharing page of a Dropbox
 * migration was empty. What these hold, by what it would cost if wrong:
 *
 *  1. **A part of it is never a list.** A page that was not asked for, a
 *     question that Dropbox refused or a number over the most, and a share
 *     nobody knew about would live on after the move.
 *  2. **A link's address is in nothing that comes back.** Who has it, has what
 *     it opens.
 *  3. *Not allowed yet* is told apart from every other refusal, because it is
 *     the one that a person can do something about.
 *  4. Only what this account shares, and only what this migration reads.
 *
 * The stand-in answers as Dropbox's own type descriptions say
 * (`__testing__/dropbox-fake.ts`). What a real one answers, no test here knows.
 */

import { describe, expect, it } from 'vitest';
import type { PermissionListing } from '@openmig/shared';
import { DropboxFileSource } from './dropbox-file-source.ts';
import type { DropboxTransport } from './dropbox-file-source.types.ts';
import {
  FakeDropbox,
  KEY,
  ME,
  MISSING_SCOPE,
  entry,
  group,
  invitee,
  link,
  sharedFile,
  sharedFolder,
  tag,
  user,
  type DropboxHolds as Dropbox,
} from './__testing__/dropbox-fake.ts';

const API = 'https://api.test/2';

function asked(box: Dropbox) {
  const fake = new FakeDropbox(box);
  return {
    calls: fake.calls,
    source: (rootPath?: string) => new DropboxFileSource(fake.transport, { apiBaseUrl: API, ...(rootPath === undefined ? {} : { rootPath }) }),
  };
}

const read = async (box: Dropbox, rootPath?: string): Promise<PermissionListing> => asked(box).source(rootPath).listOwnedShareGrants();
const grantsOf = (listing: PermissionListing) => {
  if (listing.kind !== 'listed') throw new Error(listing.reason);
  return listing.grants;
};
/** Who has what on what, as short as it goes. */
const said = async (box: Dropbox, rootPath?: string) =>
  grantsOf(await read(box, rootPath)).map((g) => [g.on, g.viaLink ? '(link)' : g.grantee, g.role]);

describe('the folders this account shares', () => {
  const box: Dropbox = {
    folders: [
      [
        sharedFolder('/Team'),
        sharedFolder('/From Bram', { access_type: tag('editor'), shared_folder_id: 'sf:bram' }),
        sharedFolder('/To read', { access_type: tag('viewer'), shared_folder_id: 'sf:read' }),
      ],
    ],
    folderMembers: {
      'sf:/Team': [
        {
          users: [ME, user('anna@example.org', 'editor'), user('above@example.org', 'viewer', { is_inherited: true })],
          groups: [group('Choir', 'viewer')],
          invitees: [invitee('carla@example.org', 'viewer')],
        },
      ],
      'sf:bram': [{ users: [user('bram@example.org', 'owner'), user('me@example.org', 'editor')], groups: [], invitees: [] }],
    },
    tree: [[entry('folder', '/Team'), entry('folder', '/From Bram')]],
  };

  it('each give the people, the group and who was only invited, and not its owner, nor whoever has it from above', async () => {
    expect(await said(box)).toEqual([
      ['Team', 'anna@example.org', 'editor'],
      // A group has no address, and its role says that it is one.
      ['Team', 'Choir', 'viewer (group)'],
      ['Team', 'carla@example.org', 'viewer'],
    ]);
  });

  it('and nobody is asked for of a folder that somebody else shares with this account', async () => {
    const { calls, source } = asked(box);
    await source().listOwnedShareGrants();
    expect(calls.filter((c) => c.route === 'sharing/list_folder_members').map((c) => c.arg['shared_folder_id'])).toEqual(['sf:/Team']);
  });

  it('say where they are, so that the page can fold what is in them, and their own name', async () => {
    const [grant] = grantsOf(
      await read({ ...box, folders: [[sharedFolder('/Clients/Ada')]], folderMembers: { 'sf:/Clients/Ada': [{ users: [ME, user('ada@example.org', 'editor')] }] } }),
    );
    expect(grant).toMatchObject({
      subject: 'drive_item',
      ownName: 'Ada',
      itemKey: '/clients/ada',
      parentKey: '/clients',
      isContainer: true,
    });
    expect(JSON.parse(grant!.raw)).toEqual({
      shared_folder_id: 'sf:/Clients/Ada',
      access_type: { '.tag': 'editor' },
      // Their address, as the privacy policy says, and not Dropbox's number for them.
      user: { email: 'ada@example.org' },
    });
  });

  it('say that one at the top is at the top, as a Nextcloud’s does', async () => {
    expect(grantsOf(await read(box))[0]).toMatchObject({ itemKey: '/team', parentKey: '/' });
  });

  it('leave out a folder that the account took out of its own Dropbox: nothing copies it', async () => {
    const gone = sharedFolder(undefined, { shared_folder_id: 'sf:gone' });
    const { calls, source } = asked({ folders: [[gone]], folderMembers: { 'sf:gone': [{ users: [ME, user('anna@example.org', 'editor')] }] } });
    expect(grantsOf(await source().listOwnedShareGrants())).toEqual([]);
    expect(calls.map((c) => c.route)).not.toContain('sharing/list_folder_members');
  });

  it('leave out whoever has no access, and name one who was invited without an address by their account', async () => {
    expect(
      await said({
        folders: [[sharedFolder('/Team')]],
        folderMembers: {
          'sf:/Team': [
            {
              users: [ME, user('visitor@example.org', 'no_access')],
              invitees: [{ access_type: tag('viewer'), invitee: tag('other'), user: { account_id: 'dbid:d', email: 'dora@example.org' } }],
            },
          ],
        },
      }),
    ).toEqual([['Team', 'dora@example.org', 'viewer']]);
  });
});

describe('the files that are shared by themselves', () => {
  const box: Dropbox = {
    folders: [[sharedFolder('/From Bram', { access_type: tag('editor'), shared_folder_id: 'sf:bram' })]],
    tree: [
      [
        entry('folder', '/Papers'),
        sharedFile('/Papers/Plan.pdf'),
        entry('file', '/Papers/Notes.txt', { has_explicit_shared_members: false }),
        entry('file', '/Papers/Own.txt'),
        entry('folder', '/From Bram'),
        // Bram's to share again, and not this account's.
        sharedFile('/From Bram/His.pdf', { sharing_info: { parent_shared_folder_id: 'sf:bram' } }),
      ],
    ],
    fileMembers: {
      'id:/Papers/Plan.pdf': [{ users: [ME, user('anna@example.org', 'viewer')], groups: [], invitees: [invitee('carla@example.org', 'editor')] }],
      'id:/From Bram/His.pdf': [{ users: [user('bram@example.org', 'owner'), user('eve@example.org', 'viewer')], groups: [], invitees: [] }],
    },
  };

  it('are found by the mark that Dropbox puts on them, each with who it is shared with', async () => {
    expect(await said(box)).toEqual([
      ['Papers/Plan.pdf', 'anna@example.org', 'viewer'],
      ['Papers/Plan.pdf', 'carla@example.org', 'editor'],
    ]);
  });

  it('are asked for without who has them through their folder, and only where there is a mark', async () => {
    const { calls, source } = asked(box);
    await source().listOwnedShareGrants();
    expect(calls.filter((c) => c.route === 'sharing/list_file_members').map((c) => c.arg)).toEqual([
      { file: 'id:/Papers/Plan.pdf', include_inherited: false },
    ]);
    expect(calls.find((c) => c.route === 'files/list_folder')!.arg).toEqual({
      path: '',
      recursive: true,
      limit: 1000,
      include_has_explicit_shared_members: true,
    });
  });

  it('say which folder they are in, by the key that folder has itself', async () => {
    expect(grantsOf(await read(box))[0]).toMatchObject({
      ownName: 'Plan.pdf',
      itemKey: '/papers/plan.pdf',
      parentKey: '/papers',
      isContainer: false,
    });
  });
});

describe('the links', () => {
  const PAST = '2001-01-01T00:00:00Z';
  const FAR = '2999-01-01T00:00:00Z';

  it('are each a grant without a person, by the level that Dropbox gives', async () => {
    const box: Dropbox = {
      tree: [[entry('folder', '/Papers'), entry('file', '/Papers/Plan.pdf')]],
      links: [
        [
          link('/Papers/Plan.pdf', { expires: FAR }, { resolved_visibility: tag('password'), link_access_level: tag('editor'), require_password: true }),
          link('/Papers', { '.tag': 'folder' }, { effective_audience: tag('public'), resolved_visibility: undefined }),
        ],
      ],
    };
    const grants = grantsOf(await read(box));
    expect(grants.map((g) => [g.on, g.viaLink, g.grantee, g.role, g.isContainer])).toEqual([
      ['Papers/Plan.pdf', true, undefined, 'editor', false],
      ['Papers', true, undefined, 'viewer', true],
    ]);
    expect(JSON.parse(grants[0]!.raw)).toEqual({
      '.tag': 'file',
      id: 'id:/Papers/Plan.pdf',
      name: 'Plan.pdf',
      expires: FAR,
      link_permissions: { resolved_visibility: tag('password'), link_access_level: tag('editor'), require_password: true },
    });
  });

  it.each([
    ['resolved_visibility', 'no_one'],
    ['resolved_visibility', 'only_you'],
    ['resolved_visibility', 'shared_folder_only'],
    ['effective_audience', 'no_one'],
    ['effective_audience', 'members'],
  ])('leave out one that gives nobody anything: %s %s', async (field, value) => {
    const only = link('/Plan.pdf', {}, { resolved_visibility: undefined, [field]: tag(value) });
    expect(await said({ tree: [[entry('file', '/Plan.pdf')]], links: [[only]] })).toEqual([]);
  });

  it.each([
    ['public', { resolved_visibility: tag('public') }],
    ['of the team', { effective_audience: tag('team'), resolved_visibility: undefined }],
    ['said in neither field', { resolved_visibility: undefined }],
    ['said two ways, one of them somebody', { resolved_visibility: tag('no_one'), effective_audience: tag('public') }],
  ])('keep one that is %s', async (_which, permissions) => {
    expect(await said({ tree: [[entry('file', '/Plan.pdf')]], links: [[link('/Plan.pdf', {}, permissions)]] })).toHaveLength(1);
  });

  it('leave out one that has expired, and keep one that has not', async () => {
    const links = [[link('/Old.pdf', { expires: PAST }), link('/New.pdf', { expires: FAR })]];
    expect(await said({ tree: [[entry('file', '/Old.pdf'), entry('file', '/New.pdf')]], links })).toEqual([['New.pdf', '(link)', 'viewer']]);
  });

  it('leave out one whose path Dropbox does not say: somebody else’s, or to what is not in this Dropbox', async () => {
    expect(await said({ links: [[link(undefined)]] })).toEqual([]);
  });
});

/** Everything at once, each list in two pages or more. */
const WHOLE: Dropbox = {
  folders: [[sharedFolder('/Team')], [sharedFolder('/Papers')], [sharedFolder('/Late')]],
  folderMembers: {
    'sf:/Team': [{ users: [ME] }, { groups: [group('Choir', 'editor')] }, { invitees: [invitee('last@example.org', 'viewer')] }],
    'sf:/Papers': [{ users: [user('papers@example.org', 'viewer')] }],
    'sf:/Late': [{ users: [user('late@example.org', 'viewer')] }],
  },
  tree: [
    [entry('folder', '/Team'), sharedFile('/Team/One.pdf')],
    [entry('folder', '/Papers'), entry('folder', '/Late')],
    [sharedFile('/Late/Two.pdf')],
  ],
  fileMembers: {
    'id:/Team/One.pdf': [{ users: [ME] }, { users: [user('one@example.org', 'viewer')] }],
    'id:/Late/Two.pdf': [{ users: [user('two@example.org', 'editor')] }],
  },
  links: [[link('/Team/One.pdf')], [], [link('/Late', { '.tag': 'folder' })]],
};

describe('a list that comes in pages', () => {
  it('is read to its last page: the folders, who is in one, the tree, who has a file, and the links', async () => {
    expect(await said(WHOLE)).toEqual([
      ['Team', 'Choir', 'editor (group)'],
      ['Team', 'last@example.org', 'viewer'],
      ['Papers', 'papers@example.org', 'viewer'],
      ['Late', 'late@example.org', 'viewer'],
      ['Team/One.pdf', 'one@example.org', 'viewer'],
      ['Late/Two.pdf', 'two@example.org', 'editor'],
      ['Team/One.pdf', '(link)', 'viewer'],
      ['Late', '(link)', 'viewer'],
    ]);
  });

  it('is no list where Dropbox says that there is more and not where', async () => {
    const { source } = asked({ links: [[link('/Plan.pdf')]] });
    const transport: DropboxTransport = async (url) => ({
      ok: true,
      status: 200,
      json: async () => (url.endsWith('list_shared_links') ? { links: [], has_more: true } : { entries: [], cursor: '', has_more: false }),
      arrayBuffer: async () => new ArrayBuffer(0),
      text: async () => '',
    });
    expect((await source().listOwnedShareGrants()).kind).toBe('listed');
    expect((await new DropboxFileSource(transport, { apiBaseUrl: API }).listOwnedShareGrants()).kind).toBe('not_discoverable');
  });
});

describe('a link’s address', () => {
  it('is in nothing that comes back, whichever of the three it came with', async () => {
    const listing = await read(WHOLE);
    expect(grantsOf(listing).length).toBeGreaterThan(5);
    expect(JSON.stringify(listing)).not.toContain(KEY);
    expect(JSON.stringify(listing)).not.toMatch(/https?:|dropbox\.com/);
  });
});

describe('more than the list can hold', () => {
  const many = (n: number): Dropbox => ({
    folders: [Array.from({ length: n }, (_, i) => sharedFolder(`/Folder ${i}`))],
    tree: [Array.from({ length: n }, (_, i) => entry('folder', `/Folder ${i}`))],
  });

  it('is not read, says so in both languages, and asks for nobody', async () => {
    const { calls, source } = asked(many(501));
    const listing = await source().listOwnedShareGrants();
    expect(listing).toMatchObject({
      kind: 'not_discoverable',
      reason: expect.stringContaining('more than 500 files and folders are shared'),
      reasonNl: expect.stringContaining('er zijn meer dan 500 bestanden en mappen gedeeld'),
      line: { about: 'drive_item', nl: expect.stringContaining('meer dan 500') },
    });
    expect(listing).not.toHaveProperty('needs');
    expect(listing).not.toHaveProperty('grants');
    expect(calls.map((c) => c.route)).toEqual(['sharing/list_folders']);
  });

  it('counts a folder, a file and a link together, and one thing shared in two ways once', async () => {
    const box: Dropbox = {
      folders: [[sharedFolder('/Team')]],
      tree: [[entry('folder', '/Team'), sharedFile('/a.pdf'), entry('file', '/b.pdf')]],
      links: [[link('/Team', { '.tag': 'folder' }), link('/b.pdf')]],
    };
    const of = async (most: number) => (await asked(box).source().listOwnedShareGrants({ maxSharedItems: most })).kind;
    expect(await of(3)).toBe('listed');
    expect(await of(2)).toBe('not_discoverable');
  });

  it('is read at the most itself', async () => {
    expect((await read(many(500))).kind).toBe('listed');
  });
});

describe('a sign-in that may not read this yet', () => {
  it('is told apart, in both languages, and asks no more', async () => {
    const { calls, source } = asked({ ...WHOLE, refuses: { 'sharing/list_folders': MISSING_SCOPE } });
    const listing = await source().listOwnedShareGrants();
    expect(listing).toMatchObject({
      kind: 'not_discoverable',
      needs: 'permission',
      reason: expect.stringContaining('no permission yet to read who you share with in Dropbox'),
      reasonNl: expect.stringContaining('nog geen toestemming om te lezen met wie u deelt in Dropbox'),
    });
    // Ours, and not the words of a refusal: nothing went wrong.
    expect(JSON.stringify(listing)).not.toMatch(/401|missing_scope/);
    expect(calls).toHaveLength(1);
  });

  it.each(['sharing/list_folder_members', 'sharing/list_file_members', 'sharing/list_shared_links'])(
    'is told apart where Dropbox says it at %s alone, and what was read before that is no list',
    async (route) => {
      expect(await read({ ...WHOLE, refuses: { [route]: MISSING_SCOPE } })).toMatchObject({ kind: 'not_discoverable', needs: 'permission' });
    },
  );

  it.each([
    ['another 401, which is a sign-in that has ended', { status: 401, body: JSON.stringify({ error: tag('invalid_access_token') }) }, 'signIn'],
    ['a 401 that is no JSON, and is one too', { status: 401, body: 'missing_scope' }, 'signIn'],
    ['the same word with another status', { status: 409, body: MISSING_SCOPE.body }, undefined],
  ])('is not %s', async (_which, refusal, needs) => {
    const listing = await read({ refuses: { 'sharing/list_folders': refusal } });
    expect(listing.kind).toBe('not_discoverable');
    expect((listing as { needs?: string }).needs).toBe(needs);
  });
});

describe('any other refusal', () => {
  const EVERY_QUESTION = [
    'sharing/list_folders',
    'sharing/list_folders/continue',
    'sharing/list_folder_members',
    'sharing/list_folder_members/continue',
    'files/list_folder',
    'files/list_folder/continue',
    'sharing/list_file_members',
    'sharing/list_file_members/continue',
    'sharing/list_shared_links',
  ];

  it.each(EVERY_QUESTION)('of %s is no list, and is said in Dropbox’s own words, for nobody knows that it passes', async (route) => {
    const body = JSON.stringify({ error_summary: 'access_error/email_unverified/..', error: tag('access_error') });
    const said = `Dropbox answered 409 on ${route}: ${body}`;
    const listing = await read({ ...WHOLE, refuses: { [route]: { status: 409, body } } });
    expect(listing).toMatchObject({
      kind: 'not_discoverable',
      reason: expect.stringContaining(said),
      line: {
        about: 'drive_item',
        // What Dropbox calls it, and not what it was asked or the brackets around it.
        en: 'Who you shared files and folders with in Dropbox. The answer was: access_error/email_unverified/..',
        nl: 'Met wie u bestanden en mappen deelde in Dropbox. Het antwoord was: access_error/email_unverified/..',
      },
    });
    expect(JSON.stringify(listing)).not.toMatch(/later/);
    expect(listing).not.toHaveProperty('needs');
  });

  it.each([429, 500, 503])('that passes by itself, as %i does, is one to try again', async (status) => {
    expect(await read({ ...WHOLE, refuses: { 'sharing/list_shared_links': { status, body: 'busy' } } })).toMatchObject({
      reasonNl: expect.stringContaining('Dropbox liet nu niet lezen met wie u deelt. Probeer het later opnieuw'),
      line: {
        en: 'Who you shared files and folders with in Dropbox. It could not be read just now. Try again later.',
        nl: 'Met wie u bestanden en mappen deelde in Dropbox. Het lezen lukte nu niet. Probeer het later opnieuw.',
      },
    });
  });

  it('over the one folder that it copies says that the folder is gone, and of a whole Dropbox does not', async () => {
    const body = JSON.stringify({ error_summary: 'path/not_found/', error: { '.tag': 'path', path: tag('not_found') } });
    const gone = { refuses: { 'files/list_folder': { status: 409, body } } };
    expect(await read(gone, '/Team')).toMatchObject({
      line: { en: 'Who you shared files and folders with in Dropbox. The folder that this migration copies is no longer there.' },
    });
    expect(JSON.stringify(await read(gone))).not.toContain('no longer there');
  });
});

/**
 * A FOLDER THAT IS KEPT APART FROM THE ONE AROUND IT, in a team's Dropbox
 * (`access_inheritance`). A share of the outer one in the new account opens the
 * inner one as well, to people who could not open it.
 */
describe('a folder that does not take over who is in the one around it', () => {
  const apart = (inheritance: string): Dropbox => ({
    folders: [
      [
        sharedFolder('/Practice'),
        sharedFolder('/Practice/Salaries', { parent_shared_folder_id: 'sf:/Practice', access_inheritance: tag(inheritance) }),
      ],
    ],
    folderMembers: {
      'sf:/Practice': [{ users: [ME, user('bram@example.org', 'editor'), user('carla@example.org', 'editor'), user('dora@example.org', 'viewer')] }],
      'sf:/Practice/Salaries': [{ users: [ME, user('Carla@example.org', 'editor'), user('dora@example.org', 'viewer')] }],
    },
  });

  it('makes whoever is on that one and not in it somebody who could not open all of it', async () => {
    expect(await said(apart('no_inherit'))).toEqual([
      ['Practice', 'bram@example.org', 'editor (not all of it)'],
      ['Practice', 'carla@example.org', 'editor'],
      ['Practice', 'dora@example.org', 'viewer'],
      ['Practice/Salaries', 'Carla@example.org', 'editor'],
      ['Practice/Salaries', 'dora@example.org', 'viewer'],
    ]);
  });

  it('and whoever may do less in it, for a share of the outer one is for all of it', async () => {
    const box = apart('no_inherit');
    const less = { ...box, folderMembers: { ...box.folderMembers, 'sf:/Practice/Salaries': [{ users: [ME, user('bram@example.org', 'viewer'), user('carla@example.org', 'editor')] }] } };
    expect((await said(less)).slice(0, 2)).toEqual([
      ['Practice', 'bram@example.org', 'editor (not all of it)'],
      ['Practice', 'carla@example.org', 'editor'],
    ]);
  });

  it('is taken for one where Dropbox says something that it does not explain, and not where it says nothing', async () => {
    expect((await said(apart('other')))[0]).toEqual(['Practice', 'bram@example.org', 'editor (not all of it)']);
    for (const box of [apart('inherit'), { ...apart('inherit'), folders: [[sharedFolder('/Practice'), sharedFolder('/Practice/Salaries')]] }]) {
      expect((await said(box))[0]).toEqual(['Practice', 'bram@example.org', 'editor']);
    }
  });

  it('asks nobody who is on one that somebody else shares: then nobody is known to be', async () => {
    const box = apart('no_inherit');
    const theirs = sharedFolder('/Practice/Salaries', { access_type: tag('editor'), access_inheritance: tag('no_inherit') });
    const { calls, source } = asked({ ...box, folders: [[sharedFolder('/Practice'), theirs]] });
    const roles = grantsOf(await source().listOwnedShareGrants()).map((g) => g.role);
    expect(roles).toEqual(['editor (not all of it)', 'editor (not all of it)', 'viewer (not all of it)']);
    expect(calls.filter((c) => c.route === 'sharing/list_folder_members')).toHaveLength(1);
  });

  it('and where the migration began at it, or in it, whoever is on the one around it is not listed: they never had it', async () => {
    for (const root of ['/Practice/Salaries', '/Practice/Salaries/2026']) {
      expect((await said(apart('no_inherit'), root)).map(([on]) => on)).not.toContain('Practice');
    }
    expect((await said(apart('inherit'), '/Practice/Salaries')).map(([on]) => on)).toContain('Practice');
  });
});

describe('a right that no press may make again', () => {
  const choir = async (member: object) =>
    said({ folders: [[sharedFolder('/Choir')]], folderMembers: { 'sf:/Choir': [{ users: [member] }] } } as Dropbox);

  it('is that of somebody of whom Dropbox gives a name and no address', async () => {
    expect(await choir(user('', 'viewer', { user: { account_id: 'dbid:1', email: '', display_name: 'jan' } }))).toEqual([['Choir', 'jan', 'viewer (no address)']]);
  });

  it('is one that Dropbox does not name, which is not one to read', async () => {
    expect(await choir({ user: { account_id: 'dbid:1', email: 'jan@example.org' } })).toEqual([['Choir', 'jan@example.org', 'other']]);
  });
});

describe('what somebody else shares with this account', () => {
  /** Dropbox marks such a file, and does not say who shared it. So it is no row, and nobody may read that they share nothing. */
  it('can hold a file that is shared by itself too, and then the answer says that there is one', async () => {
    const theirs = sharedFolder('/Family', { access_type: tag('editor') });
    const will = (over: object = {}) => sharedFile('/Family/Will.pdf', { sharing_info: { parent_shared_folder_id: 'sf:/Family' }, ...over });
    const box = (file: ReturnType<typeof sharedFile>): Dropbox => ({ folders: [[theirs]], tree: [[entry('folder', '/Family'), file]] });
    expect(await read(box(will()))).toEqual({ kind: 'listed', grants: [], fromOthers: true, apartInTheirs: true });
    expect(await read(box(will({ has_explicit_shared_members: false })))).toEqual({ kind: 'listed', grants: [], fromOthers: true });
  });

  it('is copied too, and the answer says that there is some, and only where it is in what is copied', async () => {
    const theirs = sharedFolder('/Family', { access_type: tag('editor') });
    const ofOthers = (box: Dropbox, root?: string): Promise<PermissionListing> => read(box, root);
    expect(await ofOthers({ folders: [[theirs]] })).toEqual({ kind: 'listed', grants: [], fromOthers: true });
    expect(await ofOthers({ folders: [[theirs]] }, '/Family/Photos')).toHaveProperty('fromOthers', true);
    for (const answer of [
      await ofOthers({ folders: [[theirs]] }, '/Work'),
      await ofOthers({ folders: [[sharedFolder('/Choir')]] }),
      // Taken out of this Dropbox: no pass copies it.
      await ofOthers({ folders: [[{ ...theirs, path_lower: undefined, path_display: undefined } as never]] }),
    ]) {
      expect(answer).not.toHaveProperty('fromOthers');
    }
  });
});

describe('a Paper document', () => {
  const notes = sharedFile('/Choir/Notes.paper', { is_downloadable: false, export_info: { export_as: 'html', export_options: ['html', 'markdown'] } });
  const box: Dropbox = {
    tree: [[entry('folder', '/Choir'), notes]],
    fileMembers: { 'id:/Choir/Notes.paper': [{ users: [ME, user('anna@example.org', 'editor')] }] },
    links: [[link('/Choir/Notes.paper')]],
  };
  const names = async (paper?: 'markdown' | 'html') => {
    const source = new DropboxFileSource(new FakeDropbox(box).transport, { apiBaseUrl: API, ...(paper === undefined ? {} : { nativeFilePolicies: { paper } }) });
    return grantsOf(await source.listOwnedShareGrants()).map((g) => g.on);
  };

  it('goes by the name that its copy has, by the format that the migration chose', async () => {
    expect(await names('markdown')).toEqual(['Choir/Notes.paper.md', 'Choir/Notes.paper.md']);
    expect(await names('html')).toEqual(['Choir/Notes.paper.html', 'Choir/Notes.paper.html']);
    // Refused, it has no copy, and keeps its own name.
    expect(await names()).toEqual(['Choir/Notes.paper', 'Choir/Notes.paper']);
  });
});

describe('a migration of one folder', () => {
  const box: Dropbox = {
    folders: [[sharedFolder('/Team'), sharedFolder('/Team/Plans'), sharedFolder('/Team/Plans 2'), sharedFolder('/Team/Plans/2026'), sharedFolder('/Home')]],
    folderMembers: Object.fromEntries(
      ['/Team', '/Team/Plans', '/Team/Plans 2', '/Team/Plans/2026', '/Home'].map((path) => [`sf:${path}`, [{ users: [ME, user('anna@example.org', 'viewer')] }]]),
    ),
    tree: [
      [
        entry('folder', '/Team'),
        entry('folder', '/Team/Plans'),
        entry('folder', '/Team/Plans/2026'),
        sharedFile('/Team/Plans/2026/May.pdf'),
        sharedFile('/Home/Will.pdf'),
      ],
    ],
    fileMembers: { 'id:/Team/Plans/2026/May.pdf': [{ users: [ME, user('may@example.org', 'viewer')] }] },
    links: [[link('/Team/Plans/2026/May.pdf'), link('/Home/Will.pdf'), link('/Team', { '.tag': 'folder' })]],
  };

  it('has what is shared in that folder and the folder itself, and each folder around it, and nothing beside it', async () => {
    expect(await said(box, '/Team/Plans')).toEqual([
      ['Team', 'anna@example.org', 'viewer'],
      ['Team/Plans', 'anna@example.org', 'viewer'],
      ['Team/Plans/2026', 'anna@example.org', 'viewer'],
      ['Team/Plans/2026/May.pdf', 'may@example.org', 'viewer'],
      ['Team/Plans/2026/May.pdf', '(link)', 'viewer'],
      ['Team', '(link)', 'viewer'],
    ]);
  });

  it('is the same one in any capitals, with or without its slash', async () => {
    const listed = await said(box, '/Team/Plans');
    expect(await said(box, 'team/plans')).toEqual(listed);
  });

  it('lists the files of that folder alone', async () => {
    const { calls, source } = asked(box);
    await source('/Team/Plans').listOwnedShareGrants();
    expect(calls.filter((c) => c.route === 'files/list_folder').map((c) => c.arg['path'])).toEqual(['/Team/Plans']);
  });
});

describe('a path in capitals of its own (0055 T4)', () => {
  // Of the path that Dropbox shows, only the last part is sure to be right.
  const box: Dropbox = {
    folders: [[sharedFolder('/photos/Summer')]],
    folderMembers: { 'sf:/photos/Summer': [{ users: [ME, user('anna@example.org', 'viewer')] }] },
    tree: [[entry('folder', '/Photos'), entry('folder', '/photos/Summer'), sharedFile('/photos/summer/Beach.jpg')]],
    fileMembers: { 'id:/photos/summer/Beach.jpg': [{ users: [user('bea@example.org', 'viewer')] }] },
    links: [[link('/photos/summer/Beach.jpg')]],
  };

  it('is made of each folder’s own name, as the copy’s path is', async () => {
    expect((await said(box)).map(([on]) => on)).toEqual(['Photos/Summer', 'Photos/Summer/Beach.jpg', 'Photos/Summer/Beach.jpg']);
  });

  it('and so below a folder that the migration begins at', async () => {
    expect((await said(box, '/photos')).map(([on]) => on)).toEqual(['Photos/Summer', 'Photos/Summer/Beach.jpg', 'Photos/Summer/Beach.jpg']);
  });
});
