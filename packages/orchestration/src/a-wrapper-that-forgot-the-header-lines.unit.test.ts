// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A WRAPPER OF A MAIL SOURCE THAT FORGOT THE HEADER LINES WOULD MAKE THE LIST
 * OF WHO WRITES SILENTLY ABSENT (workplan 0188 T2; ADR-0056).
 *
 * The read of header lines alone is not on the `SourceConnector` port: a
 * source is asked for it by name (`readsHeaderLines`). So a wrapper that
 * delegates the port's three methods and nothing more hides it, and the list
 * would be missing for every mailbox read through that wrapper, with nothing
 * failing. That happened once to Gmail's folder view and its measure
 * (`gmail-source-factory.ts`, 2026-09-02). Each wrapper is held here to its
 * own rule: the Graph fallback hands the read to whichever transport is
 * active, Gmail's view reads Archive from All Mail's real folder, and the
 * test marker reads marked mail only. And a class this test has never heard
 * of fails it, so a new wrapper is decided here before it ships.
 */

import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { MailSourceWithGraphFallback } from '@openmig/connectors';
import { HEADER_LINES_READ, readsHeaderLines } from '@openmig/shared';
import type {
  HeaderLineReadOptions,
  HeaderLineReader,
  HeaderLineReading,
  MailFolder,
  MailItem,
  MessageRead,
  RawMessage,
  SourceConnector,
} from '@openmig/shared';
import { GmailFolderView } from './gmail-source-factory.ts';
import { MarkedOnlyMail, markedOnlyMail } from './marked-only.ts';

const NAMES = [...HEADER_LINES_READ];

/** A source that reads header lines, and records what it was asked. */
class Reader implements SourceConnector, HeaderLineReader {
  readonly asked: Array<{ folder: string; names: ReadonlyArray<string>; cursor?: string }> = [];
  readonly askedAgain: Array<{ ref: string; names: ReadonlyArray<string> }> = [];
  private readonly folders: ReadonlyArray<MailFolder>;
  private readonly messages: ReadonlyArray<MessageRead>;
  constructor(folders: ReadonlyArray<MailFolder>, messages: ReadonlyArray<MessageRead> = []) {
    this.folders = folders;
    this.messages = messages;
  }
  async listFolders(): Promise<ReadonlyArray<MailFolder>> {
    return this.folders;
  }
  async listSince(): ReturnType<SourceConnector['listSince']> {
    return { items: [], nextCursor: { value: 'x' } };
  }
  async fetch(item: MailItem): Promise<RawMessage> {
    return { item, rfc822: new Uint8Array() };
  }
  async readHeaderLines(folder: MailFolder, options: HeaderLineReadOptions): Promise<HeaderLineReading> {
    this.asked.push({ folder: folder.path, names: options.names, ...(options.cursor !== undefined ? { cursor: options.cursor } : {}) });
    return { messages: this.messages, nextCursor: 'next', more: true };
  }
  async readHeaderLinesOf(ref: string, names: ReadonlyArray<string>): Promise<MessageRead | null> {
    this.askedAgain.push({ ref, names });
    return this.messages.find((m) => m.ref === ref) ?? null;
  }
}

/** A source that implements the port and nothing more. */
class PortOnly implements SourceConnector {
  async listFolders(): Promise<ReadonlyArray<MailFolder>> {
    return [];
  }
  async listSince(): ReturnType<SourceConnector['listSince']> {
    return { items: [], nextCursor: { value: 'x' } };
  }
  async fetch(item: MailItem): Promise<RawMessage> {
    return { item, rfc822: new Uint8Array() };
  }
}

const INBOX: MailFolder = { path: 'INBOX', specialUse: 'inbox' };

describe('the Graph fallback', () => {
  it('hands the read to the transport that is active', async () => {
    const imap = new Reader([INBOX]);
    const graph = new Reader([INBOX]);
    const source = new MailSourceWithGraphFallback(imap, () => graph);
    expect(readsHeaderLines(source)).toBe(true);
    await source.readHeaderLines(INBOX, { names: NAMES, limit: 10, cursor: 'c' });
    await source.readHeaderLinesOf('imap:1:2:INBOX', NAMES);
    expect(imap.asked).toEqual([{ folder: 'INBOX', names: NAMES, cursor: 'c' }]);
    expect(imap.askedAgain).toEqual([{ ref: 'imap:1:2:INBOX', names: NAMES }]);
    expect(graph.asked).toEqual([]);
  });

  it('reads through Graph once it fell back', async () => {
    const graph = new Reader([INBOX]);
    const imap = new Reader([INBOX]);
    imap.listFolders = async () => {
      throw new Error('AUTHENTICATIONFAILED: authentication failed');
    };
    const source = new MailSourceWithGraphFallback(imap, () => graph);
    await source.listFolders();
    expect(source.usingGraphFallback).toBe(true);
    await source.readHeaderLines(INBOX, { names: NAMES, limit: 10 });
    expect(graph.asked).toEqual([{ folder: 'INBOX', names: NAMES }]);
    expect(imap.asked).toEqual([]);
  });

  it('refuses by name when the active transport cannot, and never answers an empty reading', async () => {
    const source = new MailSourceWithGraphFallback(new PortOnly(), () => new PortOnly());
    expect(() => source.readHeaderLines(INBOX, { names: NAMES, limit: 10 })).toThrow(/cannot read header lines alone/);
  });
});

describe("Gmail's folder view", () => {
  const ALL_MAIL: MailFolder = { path: '[Gmail]/All Mail', specialUse: 'normal', listAttributes: ['\\HasNoChildren', '\\All'] };

  it('reads Archive from All Mail’s own folder, and any other folder as it is', async () => {
    const inner = new Reader([INBOX, ALL_MAIL]);
    const view = new GmailFolderView(inner);
    expect(readsHeaderLines(view)).toBe(true);
    const shown = await view.listFolders();
    const archive = shown.find((folder) => folder.catchAll === true);
    expect(archive).toBeDefined();
    expect(archive!.path).not.toBe(ALL_MAIL.path);

    await view.readHeaderLines(archive!, { names: NAMES, limit: 10 });
    await view.readHeaderLines(INBOX, { names: NAMES, limit: 10 });
    expect(inner.asked.map((a) => a.folder)).toEqual(['[Gmail]/All Mail', 'INBOX']);
  });

  it('hands a reference to the inner source as it is', async () => {
    const inner = new Reader([INBOX, ALL_MAIL]);
    await new GmailFolderView(inner).readHeaderLinesOf('imap:1:2:[Gmail]/All Mail', NAMES);
    expect(inner.askedAgain).toEqual([{ ref: 'imap:1:2:[Gmail]/All Mail', names: NAMES }]);
  });

  it('never reads Archive as empty when Gmail no longer lists All Mail', async () => {
    const inner = new Reader([INBOX]);
    const view = new GmailFolderView(inner);
    await expect(
      view.readHeaderLines({ path: 'Archive', specialUse: 'archive', catchAll: true }, { names: NAMES, limit: 10 }),
    ).rejects.toThrow(/All Mail is no longer listed/);
  });
});

describe('the test marker', () => {
  const MARKER = '[Ownpace-test]';
  const message = (ref: string, subject: string | undefined): MessageRead => ({
    lines: [
      { name: 'From', value: 'Shop <news@shop.example>' },
      ...(subject !== undefined ? [{ name: 'Subject', value: subject }] : []),
      { name: 'List-Id', value: '<news.shop.example>' },
    ],
    receivedAt: '2026-06-01T10:00:00.000Z',
    ref,
  });
  const inner = (): Reader =>
    new Reader(
      [INBOX],
      [
        message('m1', '[ownpace-TEST] a marked newsletter'),
        message('m2', 'an unmarked newsletter'),
        message('m3', undefined),
        message('m4', '=?utf-8?B?W093bnBhY2UtdGVzdF0gY2Fmw6k=?='),
      ],
    );

  it('reads marked mail only, asks for the Subject to tell, and takes it off again', async () => {
    const source = inner();
    const marked = new MarkedOnlyMail(source, MARKER);
    expect(readsHeaderLines(marked)).toBe(true);
    const read = await marked.readHeaderLines!(INBOX, { names: NAMES, limit: 10, cursor: 'c' });
    expect(source.asked).toEqual([{ folder: 'INBOX', names: [...NAMES, 'Subject'], cursor: 'c' }]);
    expect(read.messages.map((m) => m.ref)).toEqual(['m1', 'm4']);
    for (const m of read.messages) {
      expect(m.lines.map((line) => line.name)).toEqual(['From', 'List-Id']);
    }
    // The part's cursor and whether there is more are the inner source's.
    expect(read.nextCursor).toBe('next');
    expect(read.more).toBe(true);
  });

  it('reads one message again only when it is marked', async () => {
    const marked = new MarkedOnlyMail(inner(), MARKER);
    expect((await marked.readHeaderLinesOf!('m1', NAMES))?.lines.map((line) => line.name)).toEqual(['From', 'List-Id']);
    expect(await marked.readHeaderLinesOf!('m2', NAMES)).toBeNull();
    expect(await marked.readHeaderLinesOf!('gone', NAMES)).toBeNull();
  });

  it('does not say it reads header lines when the source under it cannot', () => {
    expect(readsHeaderLines(new MarkedOnlyMail(new PortOnly(), MARKER))).toBe(false);
  });

  it('is not in the way where there is no marker', () => {
    const source = inner();
    expect(markedOnlyMail(source, null)).toBe(source);
  });
});

describe('every class that is a mail source', () => {
  /** Each one, and how it comes to read header lines. A new one is decided here. */
  const DECIDED: Readonly<Record<string, string>> = {
    ImapFlowSource: 'reads them itself: BODY.PEEK[HEADER.FIELDS (…)] under EXAMINE',
    GraphMailSource: 'reads them itself: internetMessageHeaders, cut to the names asked for',
    MailSourceWithGraphFallback: 'hands on to the active transport',
    GmailFolderView: 'hands on, Archive read from All Mail',
    MarkedOnlyMail: 'hands on, marked mail only',
  };

  function classesIn(dir: string): string[] {
    const found: string[] = [];
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        if (entry.name !== '__testing__' && entry.name !== 'node_modules') found.push(...classesIn(join(dir, entry.name)));
        continue;
      }
      if (!entry.name.endsWith('.ts') || entry.name.includes('.test.')) continue;
      const text = readFileSync(join(dir, entry.name), 'utf-8');
      for (const m of text.matchAll(/class\s+(\w+)\s+implements\s+([^{]+)\{/g)) {
        if (/\bSourceConnector\b/.test(m[2]!)) found.push(m[1]!);
      }
    }
    return found;
  }

  it('is one this test decided', () => {
    const root = join(import.meta.dirname, '..', '..');
    const found = [...classesIn(join(root, 'connectors', 'src')), ...classesIn(join(root, 'orchestration', 'src'))].sort();
    expect(found).toEqual(Object.keys(DECIDED).sort());
  });
});
