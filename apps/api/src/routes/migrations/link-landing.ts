// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHERE A LINK HOLDER LANDS AFTER THE PROVIDER (workplan 0189 T15, F24; the
 * owner, 2026-12-29: *"Yes, build both together"*).
 *
 * A sign-in through a link ended on a page of this API's own, at the
 * callback's address. That address answers once: its state is used up by the
 * first answer. Somebody who pulled to refresh, or came back to a tab their
 * phone had dropped, read *"this sign-in can no longer be finished here"*,
 * just after reading that it had worked and that they should keep an address
 * only that page had shown.
 *
 * So once a sign-in is stored, the callback answers with a redirect to an
 * address that answers as often as it is asked:
 *
 * - **the person's own page**, when nothing is left to connect on the link.
 *   It says the thanks while the sign-in is recent, from what is kept with
 *   the grant (`recorded-permission.ts`, ledger 0080);
 * - **their link's page**, while accounts are left on it. It shows which is
 *   connected and which waits, with the thanks on top, and their own page
 *   comes after the last one.
 *
 * ## What still ends on this API's own page
 *
 * Every refusal, as before: nothing was stored, or the link says why. And a
 * stored sign-in on a deployment that names no web address, or whose page
 * could not be made: there is nowhere to send them, and the page says what
 * it always said.
 *
 * ## Only to this deployment's own web address
 *
 * Both addresses are built by this server from `WEB_URL` and a link's own
 * token, at the authorize call and at the ending. They are checked again
 * here, where the redirect is written: an address that is not under
 * `WEB_URL` is not followed, and the ending's page is shown in its place. A
 * redirect that could be pointed elsewhere would lend this service's name to
 * whatever page it led to.
 *
 * ## Nothing rides in the address
 *
 * No word says *it worked*, and no permission: an address is the reader's to
 * write. What the page says comes from the grant's own record.
 */

import type { Response } from 'express';
import { withoutTrailing } from '@openmig/shared';
import type { ProgressPageUrl } from './progress-page-url.ts';

/** A stored sign-in, as far as where to land reads it. */
export interface StoredSignIn {
  /** The person's own page, when one was made. */
  readonly progressUrl?: ProgressPageUrl | null | undefined;
  /** Accounts left on a person's link, and the link's own page. */
  readonly more?: { readonly left: number; readonly backUrl: string } | undefined;
}

/** Whether an address is a page under this deployment's own web address. */
function underOurWebAddress(address: string, env: NodeJS.ProcessEnv): boolean {
  const base = env.WEB_URL === undefined ? '' : withoutTrailing(env.WEB_URL, '/');
  if (base === '') return false;
  try {
    const ours = new URL(base);
    const theirs = new URL(address);
    return theirs.origin === ours.origin && theirs.pathname.startsWith(`${withoutTrailing(ours.pathname, '/')}/`);
  } catch {
    return false;
  }
}

/**
 * The address a stored sign-in lands on, or null when it ends on this API's
 * own page: back to the link while accounts are left on it, else the
 * person's own page.
 */
export function whereALinkHolderLands(stored: StoredSignIn, env: NodeJS.ProcessEnv = process.env): string | null {
  const address = stored.more ? stored.more.backUrl : (stored.progressUrl ?? null);
  return address !== null && underOurWebAddress(address, env) ? address : null;
}

/**
 * Answer the callback with the redirect. 303, so the browser asks the page
 * with a GET whatever brought it here, and with no body: the address carries
 * a link's secret, and a body would say it a second time. Never kept by a
 * cache, as the page it replaces was not.
 */
export function landOn(res: Response, address: string): void {
  res.status(303).set({ Location: address, 'Cache-Control': 'no-store' }).end();
}
