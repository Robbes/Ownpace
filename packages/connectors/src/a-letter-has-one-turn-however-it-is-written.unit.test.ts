// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * ONE LETTER, ONE NAME FOR ITS TURN (0092 T38, 2027-01-01).
 *
 * Two passes take turns for a letter by its Message-ID, and each mail writer had a reading of its own of that. Over JMAP an id
 * on a line of its own, as Microsoft 365 writes its long ones, was no id: such a letter got no turn and no look whether it was there.
 * Over IMAP the `Resent-Message-ID` above it was taken for it. And one called a letter with its brackets, the other without.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { takeTurnsFrom, turnsOfThisProcess, type RawMessage, type TurnAsked } from '@openmig/shared';
import { mailAccountOverJmap } from './__testing__/mail-account-over-jmap.ts';
import { ImapFlowDavMailTarget } from './imapflow-dav-target.ts';
import { JmapTargetWriter } from './jmap-target.ts';

let asked: TurnAsked[];
beforeEach(() => {
  asked = [];
  const turns = turnsOfThisProcess();
  takeTurnsFrom((which) => {
    asked.push(which);
    return turns(which);
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  takeTurnsFrom(turnsOfThisProcess());
});

const raw = (...headers: string[]) => ({ rfc822: new TextEncoder().encode([...headers, 'Date: Thu, 31 Dec 2026 09:00:00 +0100', '', 'x', ''].join('\r\n')) }) as RawMessage;
const server = mailAccountOverJmap({ login: 'new@example.com' });
const overJmap = () => {
  vi.stubGlobal('fetch', server.fetch);
  return new JmapTargetWriter({ baseUrl: 'https://mail.example.com', username: 'New@example.com', password: 'pw' });
};
/** Nobody answers at that address, and the turn is asked for before. */
const overImap = () => new ImapFlowDavMailTarget({ host: '127.0.0.1', port: 9, tls: false, username: 'new@EXAMPLE.com', password: 'pw' });

describe('a letter has one turn', () => {
  it.each([
    ['as it usually is', ['Message-ID: <a@mail.org>']],
    ['on a line of its own', ['Message-ID:', ' <a@mail.org>']],
    ['under a Resent-Message-ID', ['Resent-From: me@old.example', 'Resent-Message-ID: <other@old.example>', 'message-id: <a@mail.org>']],
    ['after an empty one', ['Message-ID: <>', 'Message-ID: <a@mail.org>']],
    ['the last of two, by which servers go', ['Message-ID: <b@mail.org>', 'Message-ID: <a@mail.org>']],
  ])('by its Message-ID %s, over JMAP and over IMAP', async (_how, headers) => {
    await overJmap().upsertEmail('inbox', raw(...headers), []);
    await overImap().upsertEmail('INBOX', raw(...headers), []).catch(() => undefined);
    expect(asked.map(({ account, letter }) => [account, letter])).toEqual([
      ['new@example.com', 'a@mail.org'],
      ['new@example.com', 'a@mail.org'],
    ]);
  });

  it('and a letter with its id on a line of its own is looked for, so it is there once', async () => {
    const folded = raw('Message-ID:', '\t<from-microsoft@mail.org>');
    await overJmap().upsertEmail('inbox', folded, []);
    expect(await overJmap().upsertEmail('inbox', folded, [])).toMatchObject({ created: false, adopted: true });
    expect(server.holds().filter((id) => id.includes('from-microsoft'))).toHaveLength(1);
  });
});
