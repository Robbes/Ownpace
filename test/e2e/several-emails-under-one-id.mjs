// Copyright 2026 The Ownpace authors (Apache-2.0)
//
// A person's hand in a mailbox, for emails that share ONE Message-ID (workplan
// 0092 T17). A scanner can give every scan the same one. Of three scans in a folder
// the first arrived in the new account, and nobody was told of the others. Each says
// in its `Date:` line that it was sent at another moment, as scans do.
//
//   put 1 2 3         three scans come in, and each was read
//   unread 2          marks one as unread
//   throw-away 3      from the inbox into the account's own bin
//   list              what the account holds of them, in one line:
//                     `1 read, 2 unread, 3 read; in the bin: none`
//   remove            takes every scan of every run out of every folder, the bin too
//
// Over IMAP with imapflow, as its siblings here do it, and with what they found out:
// the bin is known by its RFC 6154 flag and never by its name, and a letter is found
// by reading the headers of a folder, not by a search for one.
//
// Config via env: IMAP_HOST, IMAP_PORT, IMAP_TLS, IMAP_USER, IMAP_PASSWORD, and
// MESSAGE_ID, the one that they share. Its host names the scanner: `remove` goes by that.

import { ImapFlow } from 'imapflow';

const [what, ...numbers] = process.argv.slice(2);
const { IMAP_USER: user, IMAP_PASSWORD: pass, MESSAGE_ID: messageId } = process.env;
if (!user || !pass || !messageId) {
  console.error('[scans] IMAP_USER, IMAP_PASSWORD and MESSAGE_ID are required');
  process.exit(1);
}
const scans = numbers.map(Number);
const scanner = messageId.slice(messageId.indexOf('@'));
/** What the subject has of it, so that a page that names a letter says of which run it is. */
const run = messageId.slice(1, messageId.indexOf('@'));

const letter = (n) =>
  Buffer.from(
    [
      `Message-ID: ${messageId}`,
      `Date: Fri, 01 Jan 2027 10:00:0${n} +0000`,
      'From: Scanner <scanner@dev.local>',
      `To: ${user}`,
      `Subject: Scan ${n} (${run})`,
      'MIME-Version: 1.0',
      'Content-Type: text/plain; charset=utf-8',
      '',
      `This is scan ${n}.`,
      '',
    ].join('\r\n'),
  );

const isBin = (box) => [...(box.flags ?? [])].some((flag) => ['\\trash', '\\deleted'].includes(String(flag).toLowerCase()));
const holdsNothing = (box) => [...(box.flags ?? [])].some((flag) => ['\\noselect', '\\nonexistent'].includes(String(flag).toLowerCase()));

/** The scans in one folder that `wanted` says yes to, with their number, whether they were read, and where they are. */
async function inFolder(client, box, wanted) {
  const found = [];
  const lock = await client.getMailboxLock(box.path);
  try {
    if (client.mailbox.exists === 0) return found;
    for await (const one of client.fetch('1:*', { uid: true, flags: true, headers: ['message-id', 'subject'] }, { uid: true })) {
      const headers = (one.headers?.toString('utf-8') ?? '').replace(/\r?\n[ \t]+/g, ' ');
      const id = /^message-id:\s*(\S+)/im.exec(headers)?.[1];
      const n = Number(/^subject:\s*Scan (\d+)/im.exec(headers)?.[1]);
      if (id !== undefined && wanted(id)) found.push({ n, uid: one.uid, read: one.flags.has('\\Seen'), path: box.path, bin: isBin(box) });
    }
  } finally {
    lock.release();
  }
  return found;
}

/** Does something to the scans asked for, each of them in the inbox. */
async function toThose(client, act) {
  const there = await inFolder(client, { path: 'INBOX' }, (id) => id === messageId);
  const uids = scans.map((n) => {
    const uid = there.find((one) => one.n === n)?.uid;
    if (uid === undefined) throw new Error(`scan ${n} is not in the inbox of ${user}`);
    return uid;
  });
  const lock = await client.getMailboxLock('INBOX');
  try {
    await act(uids.join(','));
  } finally {
    lock.release();
  }
}

async function main() {
  const client = new ImapFlow({
    host: process.env.IMAP_HOST || '127.0.0.1',
    port: Number(process.env.IMAP_PORT || '993'),
    secure: (process.env.IMAP_TLS || 'true') === 'true',
    // The test servers have a certificate of their own making, as in seed-imap-source.mjs.
    tls: { rejectUnauthorized: false },
    auth: { user, pass },
    logger: false,
  });
  await client.connect();
  try {
    if (what === 'put') {
      for (const n of scans) await client.append('INBOX', letter(n), ['\\Seen']);
      console.log(`${scans.length} put in the inbox`);
      return;
    }
    if (what === 'unread') {
      await toThose(client, (uids) => client.messageFlagsRemove(uids, ['\\Seen'], { uid: true }));
      console.log(`${scans.join(', ')} unread`);
      return;
    }
    const boxes = (await client.list()).filter((box) => !holdsNothing(box));
    if (what === 'throw-away') {
      const bin = boxes.find(isBin);
      if (!bin) throw new Error(`${user} has no folder with the flag of a bin`);
      await toThose(client, (uids) => client.messageMove(uids, bin.path, { uid: true }));
      console.log(`${scans.join(', ')} thrown away`);
      return;
    }
    if (what !== 'list' && what !== 'remove') throw new Error(`what is '${what}'? One of put, unread, throw-away, list, remove`);
    const all = [];
    for (const box of boxes) all.push(...(await inFolder(client, box, (id) => (what === 'list' ? id === messageId : id.endsWith(scanner)))));
    if (what === 'remove') {
      for (const path of new Set(all.map((one) => one.path))) {
        const lock = await client.getMailboxLock(path);
        try {
          await client.messageDelete(all.filter((one) => one.path === path).map((one) => one.uid).join(','), { uid: true });
        } finally {
          lock.release();
        }
      }
      console.log(`${all.length} taken out`);
      return;
    }
    const line = (some) =>
      some
        .map(({ n, read, path, bin }) => `${n} ${read ? 'read' : 'unread'}${bin || path === 'INBOX' ? '' : ` in ${path}`}`)
        .sort()
        .join(', ') || 'none';
    console.log(`${line(all.filter((one) => !one.bin))}; in the bin: ${line(all.filter((one) => one.bin))}`);
  } finally {
    await client.logout().catch(() => client.close());
  }
}

main().catch((err) => {
  console.error(`[scans] ${what} failed: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
