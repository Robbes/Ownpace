// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHO INVITED (workplan 0189 T18, small finding i; managed migration 0081).
 *
 * The page where an invitation is answered says who invited: the address the
 * inviter signs in with, and the name they gave on the Team page where they
 * gave one. Both are kept on the open invitation's own row, and the page
 * shows them to one person, the one invited.
 *
 * ## The address first, and never a name alone
 *
 * The address is the one thing the sign-in service checked. A name is typed
 * by its member, so a name alone could be anybody's: an organisation called
 * *Familie Jansen* and a member called *Mama* would be all a stranger needs.
 * So there is no inviter without an address, and the page shows the name
 * beside the address, never in its place.
 *
 * ## Held to a shape twice, and read again when read
 *
 * The migration's checks hold both columns. This holds them first, so the
 * writer never sends a value the database would refuse with a fault, and the
 * reader passes what it reads through the same rule, as `senderOnAPage` does:
 * a value that would be refused now is shown as none.
 *
 * The rule here is the narrower of the two on purpose. The database refuses
 * what its locale calls a space or a control character; this refuses every
 * separator and every character that is not written (Unicode's Z and C), so
 * nothing passes here that a database could refuse there.
 */

import { senderNameFrom } from './sender.ts';

/** The longest address kept, in characters: what an address can be (RFC 5321). */
export const INVITER_ADDRESS_MAX_LENGTH = 254;

/** One @, with something written on each side: no space, no separator, nothing unwritten. */
const AN_ADDRESS = /^[^\s@\p{Z}\p{C}]+@[^\s@\p{Z}\p{C}]+$/u;

/** Who invited, as an invitation's page may show them. */
export interface WhoInvited {
  /** The address the inviter signs in with. */
  readonly email: string;
  /** The name they gave on the Team page. Absent where they gave none. */
  readonly name?: string;
}

/**
 * Who invited, from an address and a name as typed or as stored, or null
 * when there is no address that can be shown. A name that cannot be shown is
 * left out, and the address stands alone.
 */
export function whoInvitedFrom(stored: { readonly email: unknown; readonly name?: unknown }): WhoInvited | null {
  if (typeof stored.email !== 'string') return null;
  const email = stored.email.trim();
  const length = [...email].length;
  if (length < 3 || length > INVITER_ADDRESS_MAX_LENGTH || !AN_ADDRESS.test(email)) return null;
  const name = typeof stored.name === 'string' ? senderNameFrom(stored.name) : null;
  return { email, ...(name?.ok && name.name !== null ? { name: name.name } : {}) };
}
