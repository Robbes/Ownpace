// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * The runtime IMAP→Graph fallback (workplan 0023 T3, ADR-0006).
 *
 * The property under test is the DECISION, not the transports: an auth-class
 * IMAP failure triggers exactly one lazily-built Graph probe and flips the
 * run; anything else propagates untouched; and when both transports fail the
 * error carries both messages.
 */

import { describe, it, expect, vi } from 'vitest';
import type { SourceConnector, MailFolder } from '@openmig/shared';
import { saysHowLargeAFolderIs, withFailureCategory } from '@openmig/shared';
import {
  MailSourceWithGraphFallback,
  isImapAuthFailure,
} from './mail-source-with-graph-fallback.ts';

const IMAP_FOLDERS: MailFolder[] = [{ path: 'INBOX', specialUse: 'inbox' }];
const GRAPH_FOLDERS: MailFolder[] = [{ path: 'Inbox', specialUse: 'inbox' }];

function fakeSource(overrides: Partial<SourceConnector>): SourceConnector {
  return {
    listFolders: vi.fn().mockResolvedValue(IMAP_FOLDERS),
    listSince: vi.fn().mockResolvedValue({ items: [], nextCursor: { value: 'c' } }),
    fetch: vi.fn().mockResolvedValue({ item: {}, rfc822: new Uint8Array() }),
    ...overrides,
  } as SourceConnector;
}

describe('isImapAuthFailure', () => {
  it.each([
    'AUTHENTICATE failed.',
    'LOGIN failed.',
    'Authentication failed',
    'No supported authentication method(s)',
    'invalid token',
    'Request failed: 401',
  ])('classifies %j as an auth failure', (msg) => {
    expect(isImapAuthFailure(new Error(msg))).toBe(true);
  });

  it.each(['read ECONNRESET', 'connect ETIMEDOUT 1.2.3.4:993', 'certificate has expired'])(
    'does NOT classify %j as an auth failure',
    (msg) => {
      expect(isImapAuthFailure(new Error(msg))).toBe(false);
    },
  );

  it('does not classify an error that states its own category, whatever its words say', () => {
    // Our refusal of an address inside this service's network names the typed
    // host; `401` in that host is not a login failure (2026-11-24).
    const refused = withFailureCategory(
      'internal_address',
      new Error("mail401.example.org is an address inside this service's own network, so we do not connect to it."),
    );
    expect(isImapAuthFailure(refused)).toBe(false);
  });

  it('does not classify a non-Error', () => {
    expect(isImapAuthFailure('AUTHENTICATE failed')).toBe(false);
  });
});

describe('MailSourceWithGraphFallback', () => {
  it('delegates to IMAP when it works — the Graph source is never even built', async () => {
    const imap = fakeSource({});
    const buildGraph = vi.fn();
    const source = new MailSourceWithGraphFallback(imap, buildGraph);

    expect(await source.listFolders()).toEqual(IMAP_FOLDERS);
    await source.listSince(IMAP_FOLDERS[0]!);
    expect(buildGraph).not.toHaveBeenCalled();
    expect(source.usingGraphFallback).toBe(false);
  });

  it('flips to Graph on an auth-class IMAP failure and stays there', async () => {
    const imap = fakeSource({
      listFolders: vi.fn().mockRejectedValue(new Error('AUTHENTICATE failed.')),
    });
    const graph = fakeSource({ listFolders: vi.fn().mockResolvedValue(GRAPH_FOLDERS) });
    const buildGraph = vi.fn().mockReturnValue(graph);
    const source = new MailSourceWithGraphFallback(imap, buildGraph);

    expect(await source.listFolders()).toEqual(GRAPH_FOLDERS);
    expect(source.usingGraphFallback).toBe(true);

    // Subsequent calls all run on the Graph transport…
    await source.listSince(GRAPH_FOLDERS[0]!);
    await source.fetch({ messageId: '<a@x>', folder: GRAPH_FOLDERS[0]!, keywords: [], receivedAt: '', sourceRef: 'g1' });
    expect(graph.listSince).toHaveBeenCalledTimes(1);
    expect(graph.fetch).toHaveBeenCalledTimes(1);
    // …and IMAP is not retried, nor Graph rebuilt.
    expect(imap.listSince).not.toHaveBeenCalled();
    expect(buildGraph).toHaveBeenCalledTimes(1);
    expect(await source.listFolders()).toEqual(GRAPH_FOLDERS);
    expect(imap.listFolders).toHaveBeenCalledTimes(1);
  });

  it('propagates a non-auth failure untouched — no probe', async () => {
    const imap = fakeSource({
      listFolders: vi.fn().mockRejectedValue(new Error('connect ETIMEDOUT 1.2.3.4:993')),
    });
    const buildGraph = vi.fn();
    const source = new MailSourceWithGraphFallback(imap, buildGraph);

    await expect(source.listFolders()).rejects.toThrow('ETIMEDOUT');
    expect(buildGraph).not.toHaveBeenCalled();
    expect(source.usingGraphFallback).toBe(false);
  });

  it('asks Graph for a message Graph named, though this run never listed the folders (0188)', async () => {
    // The door that opens one sender reads one message and lists nothing, so
    // nothing has found out yet that IMAP is refused for this mailbox.
    const read = { lines: [{ name: 'From', value: 'x@shop.example' }], ref: 'graph:AAMk1' };
    const imap = Object.assign(fakeSource({}), {
      readHeaderLines: vi.fn(),
      readHeaderLinesOf: vi.fn().mockResolvedValue(null),
    });
    const graph = Object.assign(fakeSource({}), {
      readHeaderLines: vi.fn(),
      readHeaderLinesOf: vi.fn().mockResolvedValue(read),
    });
    const buildGraph = vi.fn().mockReturnValue(graph);
    const source = new MailSourceWithGraphFallback(imap, buildGraph);

    expect(await source.readHeaderLinesOf('graph:AAMk1', ['From'])).toBe(read);
    expect(graph.readHeaderLinesOf).toHaveBeenCalledWith('graph:AAMk1', ['From']);
    expect(imap.readHeaderLinesOf).not.toHaveBeenCalled();
    expect(source.usingGraphFallback).toBe(false);

    // One of IMAP's own goes to IMAP, and Graph is not built for it.
    buildGraph.mockClear();
    await source.readHeaderLinesOf('imap:7:12:INBOX', ['From']);
    expect(imap.readHeaderLinesOf).toHaveBeenCalledWith('imap:7:12:INBOX', ['From']);
    expect(buildGraph).not.toHaveBeenCalled();
  });

  it('reports BOTH failures when the Graph probe also fails', async () => {
    const imap = fakeSource({
      listFolders: vi.fn().mockRejectedValue(new Error('AUTHENTICATE failed.')),
    });
    const graph = fakeSource({
      listFolders: vi.fn().mockRejectedValue(new Error('InvalidAuthenticationToken')),
    });
    const source = new MailSourceWithGraphFallback(imap, () => graph);

    await expect(source.listFolders()).rejects.toThrow(
      /AUTHENTICATE failed.*InvalidAuthenticationToken/s,
    );
    expect(source.usingGraphFallback).toBe(false);
  });

  it('reports both failures when even CONSTRUCTING the Graph source fails', async () => {
    const imap = fakeSource({
      listFolders: vi.fn().mockRejectedValue(new Error('LOGIN failed.')),
    });
    const source = new MailSourceWithGraphFallback(imap, () => {
      throw new Error('graph-mail source: OAUTH2_CLIENT_ID is not set');
    });

    await expect(source.listFolders()).rejects.toThrow(/LOGIN failed.*OAUTH2_CLIENT_ID/s);
  });

  it('delegates listSince/fetch to IMAP before any fallback happened', async () => {
    const imap = fakeSource({});
    const source = new MailSourceWithGraphFallback(imap, vi.fn());

    await source.listSince(IMAP_FOLDERS[0]!);
    await source.fetch({ messageId: '<a@x>', folder: IMAP_FOLDERS[0]!, keywords: [], receivedAt: '', sourceRef: 'INBOX:1' });
    expect(imap.listSince).toHaveBeenCalledTimes(1);
    expect(imap.fetch).toHaveBeenCalledTimes(1);
  });

  it('forwards the window to IMAP, and to Graph once it has fallen back (workplan 0170)', async () => {
    const options = { since: new Date('2026-08-26T00:00:00Z') };
    const cursor = { value: 'c-1' };

    const imap = fakeSource({});
    await new MailSourceWithGraphFallback(imap, vi.fn()).listSince(IMAP_FOLDERS[0]!, cursor, options);
    expect(imap.listSince).toHaveBeenCalledWith(IMAP_FOLDERS[0], cursor, options);

    const refused = fakeSource({ listFolders: vi.fn().mockRejectedValue(new Error('AUTHENTICATE failed.')) });
    const graph = fakeSource({ listFolders: vi.fn().mockResolvedValue(GRAPH_FOLDERS) });
    const fellBack = new MailSourceWithGraphFallback(refused, () => graph);
    await fellBack.listFolders();
    await fellBack.listSince(GRAPH_FOLDERS[0]!, cursor, options);
    expect(graph.listSince).toHaveBeenCalledWith(GRAPH_FOLDERS[0], cursor, options);
  });

  it('says how large a folder is as the active transport does: Graph’s answer, and nothing on IMAP (0171 T14)', async () => {
    const graph = Object.assign(fakeSource({ listFolders: vi.fn().mockResolvedValue(GRAPH_FOLDERS) }), {
      bytesIn: vi.fn().mockResolvedValue(4_096),
    });

    // The count asks whether a source can say it before the first listing, and
    // that listing is where the transport is found out. So this one always can.
    const onImap = new MailSourceWithGraphFallback(fakeSource({}), () => graph);
    expect(saysHowLargeAFolderIs(onImap)).toBe(true);
    await onImap.listFolders();
    expect(await onImap.bytesIn(IMAP_FOLDERS[0]!)).toBeUndefined();
    expect(graph.bytesIn).not.toHaveBeenCalled();

    const refused = fakeSource({ listFolders: vi.fn().mockRejectedValue(new Error('AUTHENTICATE failed.')) });
    const fellBack = new MailSourceWithGraphFallback(refused, () => graph);
    await fellBack.listFolders();
    expect(await fellBack.bytesIn(GRAPH_FOLDERS[0]!)).toBe(4_096);
    expect(graph.bytesIn).toHaveBeenCalledExactlyOnceWith(GRAPH_FOLDERS[0]);
  });
});
