// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A LETTER THAT WOULD TAKE OTHERS ALONG STAYS (workplan 0190 T10, 2027-01-02).
 *
 * An IMAP server without MOVE has a letter copied to the bin, marked as deleted where it was, and taken out with an EXPUNGE. And without UIDPLUS that
 * EXPUNGE takes out every letter of the mailbox that is marked so, also those that its owner marked and meant to look at again. imapflow falls
 * back to that without a word, for a move as well as for a deletion. We refused the second, and the first went through. So at a server with a
 * bin and with neither of the two, the removal of one letter destroyed what nobody had asked about.
 *
 * Now nothing is removed there, for starting over nor for a press on one. And whoever counts hears why, and not that the account gives no answer.
 * The library here is the real one. What it does by itself at such a server is the first case, or there would be nothing to refuse.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ImapFlow } from 'imapflow';
import { mailAccountOverImap, SENT_AT, type MailAccountOverImap } from './__testing__/mail-account-over-imap.ts';
import { ImapFlowDavMailTarget } from './imapflow-dav-target.ts';

const OURS = '<ours@mail.org>';
const THEIRS = '<marked-and-not-yet-gone@mail.org>';
let account: MailAccountOverImap;
let writer: ImapFlowDavMailTarget;

/** A new account with our letter and one that its owner marked as deleted, at a server that can do this beside IMAP4rev1. */
async function newAccount(capabilities: string[], { bin = true } = {}) {
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  account = await mailAccountOverImap(...capabilities);
  if (bin) account.mailbox('Deleted Items', '\\Trash');
  const uid = String(account.put('INBOX', OURS));
  account.put('INBOX', THEIRS, '\\Deleted');
  writer = new ImapFlowDavMailTarget({ host: '127.0.0.1', port: account.port, tls: false, username: 'noor', password: 'app-password' });
  const how = { writtenIn: 'INBOX', expectedTargetVersion: account.validityOf('INBOX'), naturalKey: OURS, sentAt: SENT_AT };
  const changing = () => account.asked.filter((one) => /^(?:UID )?(?:MOVE|COPY|STORE|EXPUNGE|CLOSE)\b/.test(one));
  return { uid, how, changing };
}
afterEach(async () => {
  await writer?.disconnect();
  await account.close();
  vi.restoreAllMocks();
});

it('the library itself takes out both there, when it is asked to move the one', async () => {
  const { uid } = await newAccount([]);
  const client = new ImapFlow({ host: '127.0.0.1', port: account.port, secure: false, auth: { user: 'noor', pass: 'app-password' }, logger: false });
  await client.connect();
  const lock = await client.getMailboxLock('INBOX');
  await client.messageMove(uid, 'Deleted Items', { uid: true });
  lock.release();
  await client.logout();
  expect([account.holds('INBOX'), account.holds('Deleted Items')]).toEqual([[], [OURS]]);
});

describe.each([['with a bin', true], ['without one', false]])('a server with neither MOVE nor UIDPLUS, %s', (_what, bin) => {
  it.each([
    ['the count of starting over', { onlyLook: true }],
    ['its removal', { goneCounts: true, comesAgain: true as const }],
    ['a press on one', {}],
  ])('keeps every letter, and says why: %s', async (_which, more) => {
    const { uid, how, changing } = await newAccount([], { bin });
    expect(await writer.removeItem(uid, { ...how, ...more })).toEqual({ othersWouldGo: true });
    expect(changing()).toEqual([]);
    expect(account.holds('INBOX')).toEqual([OURS, `${THEIRS} \\Deleted`]);
  });
});

describe('a server that can take out one letter by itself', () => {
  it.each([
    ['MOVE', ['MOVE'], ['UID MOVE']],
    ['UIDPLUS', ['UIDPLUS'], ['UID COPY', 'UID STORE', 'UID EXPUNGE']],
  ])('has it in its bin, and the other stays as it was: %s', async (_what, capabilities, commands) => {
    const { uid, how, changing } = await newAccount(capabilities);
    expect(await writer.removeItem(uid, { ...how, onlyLook: true })).toEqual({ kind: 'binned' });
    expect(changing()).toEqual([]);
    expect(await writer.removeItem(uid, how)).toEqual({ kind: 'binned' });
    expect(changing().map((one) => one.split(' ').slice(0, 2).join(' '))).toEqual(commands);
    expect([account.holds('INBOX'), account.holds('Deleted Items')]).toEqual([[`${THEIRS} \\Deleted`], [expect.stringContaining(OURS)]]);
  });

  it('but MOVE is of no use without a bin to move it to', async () => {
    const { uid, how, changing } = await newAccount(['MOVE'], { bin: false });
    for (const onlyLook of [true, false]) expect(await writer.removeItem(uid, { ...how, onlyLook })).toEqual({ othersWouldGo: true });
    expect(changing()).toEqual([]);
  });
});

it('a letter that is not there any more, or is another one, is told as before: none of that takes anything along', async () => {
  const { how } = await newAccount([]);
  expect(await writer.removeItem('99', { ...how, onlyLook: true })).toEqual({});
  expect(await writer.removeItem('2', { ...how, onlyLook: true })).toEqual({});
});
