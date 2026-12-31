// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A FOLDER THAT TAKES ANOTHER ONE'S NAME, AT MICROSOFT (0092 T20, 2026-12-31).
 *
 * Somebody ends a year: *Projects* becomes *Projects 2025*, and a new *Projects* is made. What a pass
 * keeps of a folder is a link that Microsoft gave for that very folder, and it was kept under the
 * folder's path. So the new *Projects* was read by the old one's link: what came into *Projects 2025*
 * was taken for mail of the new folder, and the new folder's own mail was never copied, with nothing said.
 *
 * Over the real reader of Microsoft Graph and the real pass.
 */
import { describe, it, expect } from 'vitest';
import { asMappingId, asTenantId, type TokenProvider } from '@openmig/shared';
import { FAKE_GRAPH_BASE, FakeGraphDelta } from '../../connectors/src/__testing__/graph-delta-fake.ts';
import { GraphMailSource } from '../../connectors/src/graph-mail-source.ts';
import { runShadowPass } from './reconcile.ts';
import { MemoryCursorStore, MemoryLedger, MemoryTarget } from './__testing__/memory.ts';

const TENANT = asTenantId('0092d020-e29b-41d4-a716-446655440001');
const MAPPING = asMappingId('0092d020-e29b-41d4-a716-446655440002');
const tokens = {
  getToken: () => Promise.resolve({ accessToken: 'token', tokenType: 'Bearer', expiresAt: Date.now() + 3_600_000 }),
} as unknown as TokenProvider;

/** A new account that says what was written in it, and where. */
class NewMailbox extends MemoryTarget {
  readonly written: string[] = [];
  override async upsertEmail(...asked: Parameters<MemoryTarget['upsertEmail']>): ReturnType<MemoryTarget['upsertEmail']> {
    const answer = await super.upsertEmail(...asked);
    if (answer.created) this.written.push(`${asked[1].item.folder.path}: ${/Subject: (.*)\r/.exec(new TextDecoder().decode(asked[1].rfc822))![1]}`);
    return answer;
  }
}

/** An Outlook mailbox whose folders can be renamed: each keeps its id, and the links that were given for it. */
function outlook() {
  const graph = new FakeGraphDelta();
  const folders = new Map<string, string>();
  const json = (value: unknown) => {
    const body = JSON.stringify(value);
    return { status: 200, body, bodyBytes: new TextEncoder().encode(body), headers: {} };
  };
  const list = () => graph.routes.set(`${FAKE_GRAPH_BASE}/mailFolders`, json({ value: [...folders].map(([id, displayName]) => ({ id, displayName })) }));
  const target = new NewMailbox();
  const ledger = new MemoryLedger();
  const cursors = new MemoryCursorStore();
  return {
    target,
    ledger,
    cursors,
    folder(id: string, name: string): void {
      if (!folders.has(id)) graph.collection(`/mailFolders/${id}/messages`);
      folders.set(id, name);
      list();
    },
    mail(folderId: string, subject: string): void {
      graph.put(`/mailFolders/${folderId}/messages`, { id: `m-${subject}`, internetMessageId: `<${subject}@example.org>`, receivedDateTime: '2026-12-31T09:00:00Z', isRead: true });
      const mime = `Message-ID: <${subject}@example.org>\r\nSubject: ${subject}\r\n\r\nbody\r\n`;
      graph.routes.set(`${FAKE_GRAPH_BASE}/messages/m-${subject}/$value`, { ...json(''), body: mime, bodyBytes: new TextEncoder().encode(mime) });
    },
    pass: () =>
      runShadowPass({
        tenantId: TENANT,
        mappingId: MAPPING,
        source: new GraphMailSource(tokens, 'tenant', undefined, { httpClient: graph.client }),
        target,
        ledger,
        cursors,
        sourceIsAuthorityOnExistence: true,
        stillTheAuthority: async () => true,
      }),
  };
}

describe('a mail folder of Outlook that takes the name another one had', () => {
  it('is read as the folder it is: its own mail arrives in it, and that of the other in the other', async () => {
    const m = outlook();
    m.folder('one', 'Projects');
    m.mail('one', 'last-year');
    await m.pass();
    expect(m.target.written).toEqual(['Projects: last-year']);

    m.folder('one', 'Projects 2025');
    m.folder('two', 'Projects');
    m.mail('two', 'this-year');
    await m.pass();
    expect(m.target.written.slice(1)).toEqual(['Projects: this-year']);

    m.mail('one', 'an-answer-to-last-year');
    m.mail('two', 'another-of-this-year');
    await m.pass();
    expect(m.target.written.slice(2).sort()).toEqual(['Projects 2025: an-answer-to-last-year', 'Projects: another-of-this-year']);
    expect(await m.pass()).toMatchObject({ scanned: 0, created: 0 });
  });

  it('gets the mail that an earlier release passed over, in a migration that already runs', async () => {
    const m = outlook();
    m.folder('one', 'Projects');
    m.mail('one', 'last-year');
    await m.pass();
    m.folder('one', 'Projects 2025');
    m.folder('two', 'Projects');
    m.mail('two', 'this-year');
    // What such a release kept: the link alone, under the path, of the folder that had the name then.
    const kept = (await m.cursors.get(TENANT, MAPPING, 'Projects'))!.value;
    const link = kept.slice(kept.indexOf('|') + 1);
    expect(link).toMatch(/\/mailFolders\/one\/messages\/delta\?/);
    await m.cursors.set(TENANT, MAPPING, 'Projects', { value: `graph-mail-delta:${link}` });
    await m.pass();
    expect(m.target.written.slice(1)).toEqual(['Projects: this-year']);
  });

  it('reads on from such a link where the folder is the one it was', async () => {
    const m = outlook();
    m.folder('one', 'Projects');
    m.mail('one', 'last-year');
    await m.pass();
    const kept = (await m.cursors.get(TENANT, MAPPING, 'Projects'))!.value;
    await m.cursors.set(TENANT, MAPPING, 'Projects', { value: `graph-mail-delta:${kept.slice(kept.indexOf('|') + 1)}` });
    m.mail('one', 'the-next');
    expect(await m.pass(), 'not from its beginning').toMatchObject({ scanned: 1, created: 1 });
  });

  it('and so are two folders that changed names', async () => {
    const m = outlook();
    m.folder('one', 'Home');
    m.folder('two', 'Work');
    m.mail('one', 'of-home');
    m.mail('two', 'of-work');
    await m.pass();
    m.folder('one', 'Work');
    m.folder('two', 'Home');
    m.mail('one', 'later-of-the-first');
    m.mail('two', 'later-of-the-second');
    await m.pass();
    await m.pass();
    expect(m.target.written.slice(2).sort()).toEqual(['Home: later-of-the-second', 'Work: later-of-the-first']);
  });
});
