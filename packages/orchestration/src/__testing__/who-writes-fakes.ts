// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A MAILBOX THAT READS HEADER LINES ALONE, IN MEMORY (workplan 0188 T4, T8).
 *
 * For the tests of the scan and of the doors: a mail source that holds seeded
 * messages by folder and answers the read of header lines the way the real
 * sources do: in parts, each message once, a cursor of its own form, and a
 * cursor under another numbering refused with nothing read. It never holds a
 * message's text, because nothing here could ask for one.
 */

import type {
  HeaderLine,
  HeaderLineReadOptions,
  HeaderLineReader,
  HeaderLineReading,
  MailFolder,
  MailItem,
  MessageRead,
  RawMessage,
  SourceConnector,
} from '@openmig/shared';
import { onlyTheLinesRead } from '@openmig/shared';

export interface SeededMessage {
  readonly uid: number;
  readonly at: string;
  readonly lines: Readonly<Record<string, string>>;
}

export function seeded(uid: number, at: string, lines: Record<string, string>): SeededMessage {
  return { uid, at, lines };
}

/** A newsletter of a list with its own identifier, confirmed by the old provider. */
export const newsletter = (uid: number, at: string, shop = 'shop.example'): SeededMessage =>
  seeded(uid, at, {
    From: `The Shop <news@${shop}>`,
    Subject: `Offers of the week ${uid}`,
    'List-Id': `Shop News <news.${shop}>`,
    'List-Unsubscribe': `<https://${shop}/u/${uid}>, <mailto:leave@${shop}?subject=unsubscribe>`,
    'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
    'Authentication-Results': `mx.old.example; dkim=pass header.d=${shop}; dmarc=pass header.from=${shop}`,
  });

/** An account's own mail, said by a header line to be a machine's. */
export const accountMail = (uid: number, at: string, org = 'bank.example'): SeededMessage =>
  seeded(uid, at, {
    From: `Bank <service@${org}>`,
    Subject: `Your statement ${uid}`,
    'Auto-Submitted': 'auto-generated',
    'Authentication-Results': `mx.old.example; dkim=pass header.d=${org}`,
  });

/** A person who simply wrote. The old provider stamps their mail too, as it stamps all it takes in. */
export const personalMail = (uid: number, at: string): SeededMessage =>
  seeded(uid, at, {
    From: 'Jan <jan@family.example>',
    Subject: `Sunday ${uid}`,
    'Authentication-Results': 'mx.old.example; dkim=pass header.d=family.example',
  });

/**
 * A mailbox's everyday mail: `count` messages of a person who simply wrote,
 * one a day from `from`, numbered from `firstUid`. Enough of it and the list
 * knows which server stamps this mailbox's mail (`stampOf`), which is what
 * lets a line confirm a sender at all.
 */
export const everydayMail = (count: number, firstUid = 1000, from = '2026-09-01T09:00:00Z'): SeededMessage[] =>
  Array.from({ length: count }, (_, i) => personalMail(firstUid + i, new Date(Date.parse(from) + i * 86_400_000).toISOString()));

export class SeededMailbox implements SourceConnector, HeaderLineReader {
  /** Every reading asked of it: the folder, the cursor and the names. */
  readonly readings: Array<{ folder: string; cursor?: string; names: ReadonlyArray<string>; since?: string }> = [];
  /** Every single message asked for again, by its reference. */
  readonly readAgain: string[] = [];
  /** The numbering of each folder: change one to make its cursors stale. */
  readonly numbering = new Map<string, number>();
  private readonly folders: MailFolder[];
  private readonly mail = new Map<string, SeededMessage[]>();
  /** Set to make the next reading throw, as a source that refuses. */
  failNext: Error | null = null;

  constructor(folders: ReadonlyArray<MailFolder>) {
    this.folders = [...folders];
    for (const folder of folders) {
      this.mail.set(folder.path, []);
      this.numbering.set(folder.path, 1);
    }
  }

  put(folder: string, ...messages: SeededMessage[]): this {
    const held = this.mail.get(folder);
    if (held === undefined) throw new Error(`SeededMailbox: no folder ${folder}`);
    held.push(...messages);
    held.sort((a, b) => a.uid - b.uid);
    return this;
  }

  /** Take a message out of a folder, as a person who deleted it. */
  remove(folder: string, uid: number): void {
    const held = this.mail.get(folder) ?? [];
    this.mail.set(
      folder,
      held.filter((message) => message.uid !== uid),
    );
  }

  /** The server gives the folder a new numbering: every cursor and reference into it is stale. */
  /** The person renames a folder: its mail and its numbering go with it, under the new path. */
  rename(from: string, to: string): void {
    const at = this.folders.findIndex((folder) => folder.path === from);
    if (at === -1) throw new Error(`SeededMailbox: no folder ${from} to rename`);
    this.folders[at] = { ...this.folders[at]!, path: to };
    this.mail.set(to, this.mail.get(from) ?? []);
    this.mail.delete(from);
    this.numbering.set(to, this.numbering.get(from) ?? 1);
    this.numbering.delete(from);
  }

  renumber(folder: string): void {
    this.numbering.set(folder, (this.numbering.get(folder) ?? 1) + 1);
  }

  async listFolders(): Promise<ReadonlyArray<MailFolder>> {
    return this.folders;
  }
  async listSince(): ReturnType<SourceConnector['listSince']> {
    return { items: [], nextCursor: { value: 'unused' } };
  }
  async fetch(item: MailItem): Promise<RawMessage> {
    throw new Error(`SeededMailbox: a message's text was asked for (${item.sourceRef}); the list never reads one`);
  }

  private read(folder: string, message: SeededMessage, names: ReadonlyArray<string>): MessageRead {
    const lines: HeaderLine[] = Object.entries(message.lines).map(([name, value]) => ({ name, value }));
    return {
      lines: onlyTheLinesRead(lines, names),
      receivedAt: message.at,
      ref: `seeded:${this.numbering.get(folder)}:${message.uid}:${folder}`,
    };
  }

  async readHeaderLines(folder: MailFolder, options: HeaderLineReadOptions): Promise<HeaderLineReading> {
    this.readings.push({
      folder: folder.path,
      names: options.names,
      ...(options.cursor !== undefined ? { cursor: options.cursor } : {}),
      ...(options.since !== undefined ? { since: options.since.toISOString() } : {}),
    });
    if (this.failNext !== null) {
      const error = this.failNext;
      this.failNext = null;
      throw error;
    }
    const numbering = this.numbering.get(folder.path) ?? 1;
    let after = 0;
    if (options.cursor !== undefined) {
      const m = /^seeded:(\d+):(\d+)$/.exec(options.cursor);
      if (m === null || Number(m[1]) !== numbering) return { messages: [], nextCursor: '', more: false, cursorRefused: true };
      after = Number(m[2]);
    }
    const since = options.since;
    const left = (this.mail.get(folder.path) ?? [])
      .filter((message) => message.uid > after)
      .filter((message) => since === undefined || Date.parse(message.at) >= since.getTime());
    const part = left.slice(0, options.limit);
    const last = part.length > 0 ? part[part.length - 1]!.uid : after;
    return {
      messages: part.map((message) => this.read(folder.path, message, options.names)),
      nextCursor: `seeded:${numbering}:${last}`,
      more: left.length > part.length,
    };
  }

  async readHeaderLinesOf(ref: string, names: ReadonlyArray<string>): Promise<MessageRead | null> {
    this.readAgain.push(ref);
    const m = /^seeded:(\d+):(\d+):([\s\S]+)$/.exec(ref);
    if (m === null) return null;
    const folder = m[3]!;
    if (Number(m[1]) !== this.numbering.get(folder)) return null;
    const message = (this.mail.get(folder) ?? []).find((held) => held.uid === Number(m[2]));
    return message === undefined ? null : this.read(folder, message, names);
  }
}
