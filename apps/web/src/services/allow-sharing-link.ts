// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHERE SOMEBODY LETS OWNPACE READ WHO THEY SHARE WITH (workplan 0055 T6): an
 * account on the page Accounts, with its *Reconnect* open and the box for it
 * ticked.
 *
 * The Sharing page names the account, and Accounts opens it. Both read the
 * place here, because neither page may load the other's code for one word.
 */

/** What the address names, after the `#`. */
export const allowSharingAnchor = (connectionId: string): string => `allow-sharing-${connectionId}`;

/** The link to it. */
export const allowSharingPage = (connectionId: string): string => `/connections#${allowSharingAnchor(connectionId)}`;
