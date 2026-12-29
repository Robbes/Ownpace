// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * THE ONE LINK, AS ITS TWO HALVES KNOW IT (ADR-0035, amended 2026-11-26;
 * workplan 0176 T4, §8; the owner: *"Yes, we work with one link."*).
 *
 * One address asks for permission while an account waits, and is the
 * person's progress page before and after (`OneLink.tsx`). The steps that ask
 * and the progress page were two pages under two addresses, and each is
 * still that for a link sent before. Under the one link each learns here that
 * it is a half:
 *
 * - where the other half is, so each can offer the way to it;
 * - how many accounts still wait, as the server says with the person's page;
 * - and, for the steps, whom to tell when the last account was connected on
 *   this screen, so the page becomes the person's own with no screen in
 *   between that speaks of another link.
 *
 * Apart from the page itself, because the halves import this and the page
 * imports the halves.
 */
import React from 'react';

/** What a half is told when it is drawn under the one link. Null under an older link's own address. */
export interface OneLinkWays {
  readonly link: string;
  /** How many of the person's accounts the link can still be pressed for now. */
  readonly waiting: number;
  /**
   * How many of those are connected and asked for again, a connection that
   * stopped by itself among them (workplan 0176 §8.4). When that is all of
   * them, the page says *again*, and not *not connected yet*.
   */
  readonly again: number;
  /** The last account was connected on the steps themselves, by a password: show the person's page. */
  readonly allConnected: () => void;
}

export const OneLinkContext = React.createContext<OneLinkWays | null>(null);

/** The one link's addresses. Its token is one path segment, as on the older pages. */
export const ONE_LINK = {
  page: (link: string): string => `/link/${link}`,
  progress: (link: string): string => `/link/${link}/progress`,
  all: (link: string): string => `/link/${link}/all`,
} as const;

/**
 * Which address a person's page is under, from the path it was opened at:
 * the one link's, or an older link's own (`/grant/…`). A page drawn under
 * either builds its ways from this, so nobody is sent from one to the other.
 */
export function isUnderTheOneLink(pathname: string): boolean {
  return pathname.startsWith('/link/');
}
