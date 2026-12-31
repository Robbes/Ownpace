// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHERE A PATH THAT A DAV SERVER NAMES STANDS UNDER AN ADDRESS OF OURS
 * (2026-12-30).
 *
 * A server lists an account with paths of its own, and what is kept of each is
 * what stands under the address that was asked: `brief.txt`, and not
 * `/remote.php/dav/files/anna/brief.txt`. So the front has to come off, in the
 * old account and in the new one.
 *
 * ONE NAME HAS MORE THAN ONE SPELLING IN A URL. An `@`, a comma or an
 * apostrophe may stand in a path as it is, and may be escaped (RFC 3986 §2.2,
 * §3.3), and the two name one thing. We escape with `encodeURIComponent`,
 * somebody types an address by hand, and the server answers in its own way:
 * Nextcloud escapes all but letters, digits and `_-.~()/`.
 *
 * Until 2026-12-30 both ends compared the two as text, the one with neither
 * side decoded and the other with one of the two. So an address with such a
 * character in it never matched what the server said:
 *
 *  - in the new account every file was passed over as one that is not ours, and
 *    the check said that not one had arrived. A space and an accent did it too.
 *    The app itself makes such an address: a Nextcloud user name may be a mail
 *    address, and where two accounts go to one place each gets a folder named
 *    after it (`anna@gmail.com`);
 *  - in the old account, with an address typed by hand, the whole of the
 *    server's path was taken for the folder, and the next request asked for a
 *    folder that does not exist.
 *
 * So NAMES are compared here, one by one, and not characters.
 */

/** The names in a URL's path, as they read: nothing escaped, and none empty. */
export function namesInPath(path: string): string[] {
  return path.split('/').filter((name) => name !== '').map(asItReads);
}

/**
 * A path as it reads, name by name: what `decodeURIComponent` makes of it, and a
 * name that is no text (a server that writes `caf%E9`) as it was written. One
 * such name, somewhere deep in an account, is not the end of its listing.
 */
export function pathAsItReads(path: string): string {
  return path.split('/').map(asItReads).join('/');
}

/** `anna%40gmail.com` and `anna@gmail.com` are both the second. */
function asItReads(name: string): string {
  try {
    // A `%` that escapes nothing stands for itself, as a server reads it.
    return decodeURIComponent(name.replace(/%(?![0-9a-f]{2})/gi, '%25'));
  } catch {
    // Escaped bytes that are no text: compared as they were written.
    return name;
  }
}

/**
 * What is left of `path` under `front`, as the server wrote it, or undefined
 * when it does not stand there. Both are the path of a URL, in any spelling.
 *
 * Not decoded, because it goes on to be a natural key: the caller decodes it as
 * it always did, so a file that was copied before keeps the name it has in the
 * ledger. For the same reason ONE slash is taken off the front of it.
 */
export function underAddress(front: string, path: string): string | undefined {
  let at = 0;
  for (const name of namesInPath(front)) {
    while (path[at] === '/') at += 1;
    const slash = path.indexOf('/', at);
    const end = slash === -1 ? path.length : slash;
    if (at === end || asItReads(path.slice(at, end)) !== name) return undefined;
    at = end;
  }
  return path[at] === '/' ? path.slice(at + 1) : path.slice(at);
}
